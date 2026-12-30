/* Petit serveur local Windows : ouvre le jeu dans le navigateur. */
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <winsock2.h>
#include <ws2tcpip.h>
#include <shellapi.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#pragma comment(lib, "ws2_32.lib")

static char g_root[MAX_PATH];

static const char *mime_of(const char *path) {
  const char *dot = strrchr(path, '.');
  if (!dot) return "application/octet-stream";
  if (!_stricmp(dot, ".html")) return "text/html; charset=utf-8";
  if (!_stricmp(dot, ".js")) return "text/javascript; charset=utf-8";
  if (!_stricmp(dot, ".css")) return "text/css; charset=utf-8";
  if (!_stricmp(dot, ".json")) return "application/json";
  if (!_stricmp(dot, ".png")) return "image/png";
  if (!_stricmp(dot, ".jpg") || !_stricmp(dot, ".jpeg")) return "image/jpeg";
  if (!_stricmp(dot, ".svg")) return "image/svg+xml";
  if (!_stricmp(dot, ".webp")) return "image/webp";
  if (!_stricmp(dot, ".ico")) return "image/x-icon";
  if (!_stricmp(dot, ".woff2")) return "font/woff2";
  return "application/octet-stream";
}

static void url_decode(char *s) {
  char *r = s, *w = s;
  while (*r) {
    if (*r == '%' && r[1] && r[2]) {
      char hex[3] = {r[1], r[2], 0};
      *w++ = (char)strtol(hex, NULL, 16);
      r += 3;
    } else if (*r == '+') {
      *w++ = ' ';
      r++;
    } else {
      *w++ = *r++;
    }
  }
  *w = 0;
}

static int under_root(const char *full) {
  char root[MAX_PATH], file[MAX_PATH];
  if (!GetFullPathNameA(g_root, MAX_PATH, root, NULL)) return 0;
  if (!GetFullPathNameA(full, MAX_PATH, file, NULL)) return 0;
  size_t n = strlen(root);
  if (_strnicmp(file, root, n) != 0) return 0;
  return file[n] == '\\' || file[n] == '/' || file[n] == 0;
}

static void send_file(SOCKET client, const char *rel) {
  char path[MAX_PATH * 2];
  if (strcmp(rel, "/") == 0) rel = "/index.html";
  snprintf(path, sizeof(path), "%s%s", g_root, rel);
  for (char *p = path; *p; p++)
    if (*p == '/') *p = '\\';
  if (!under_root(path)) {
    const char *msg = "HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n";
    send(client, msg, (int)strlen(msg), 0);
    return;
  }
  FILE *f = fopen(path, "rb");
  if (!f) {
    const char *msg = "HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nintrouvable";
    send(client, msg, (int)strlen(msg), 0);
    return;
  }
  fseek(f, 0, SEEK_END);
  long size = ftell(f);
  fseek(f, 0, SEEK_SET);
  char header[512];
  snprintf(header, sizeof(header),
           "HTTP/1.1 200 OK\r\nContent-Type: %s\r\nContent-Length: %ld\r\nConnection: close\r\nCache-Control: no-cache\r\n\r\n",
           mime_of(path), size);
  send(client, header, (int)strlen(header), 0);
  char buf[65536];
  size_t n;
  while ((n = fread(buf, 1, sizeof(buf), f)) > 0) {
    size_t off = 0;
    while (off < n) {
      int sent = send(client, buf + off, (int)(n - off), 0);
      if (sent <= 0) {
        fclose(f);
        return;
      }
      off += (size_t)sent;
    }
  }
  fclose(f);
}

static int header_length(const char *headers, const char *key) {
  size_t klen = strlen(key);
  const char *p = headers;
  while (p && *p) {
    if (_strnicmp(p, key, (int)klen) == 0) {
      p += klen;
      while (*p == ' ') p++;
      return atoi(p);
    }
    p = strstr(p, "\r\n");
    if (p) p += 2;
  }
  return -1;
}

static void reply(SOCKET client, int code, const char *text) {
  char msg[256];
  snprintf(msg, sizeof(msg), "HTTP/1.1 %d %s\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: %d\r\n\r\n%s",
           code, code == 200 ? "OK" : "Error", (int)strlen(text), text);
  send(client, msg, (int)strlen(msg), 0);
}

static int write_fleet(const char *body, int len) {
  char dest[MAX_PATH], tmp[MAX_PATH];
  snprintf(dest, sizeof(dest), "%s\\fleet.json", g_root);
  snprintf(tmp, sizeof(tmp), "%s\\fleet.%lu.tmp", g_root, GetCurrentThreadId());
  FILE *f = fopen(tmp, "wb");
  if (!f) return 0;
  int ok = fwrite(body, 1, (size_t)len, f) == (size_t)len;
  if (fclose(f) != 0) ok = 0;
  if (!ok) {
    DeleteFileA(tmp);
    return 0;
  }
  if (!MoveFileExA(tmp, dest, MOVEFILE_REPLACE_EXISTING)) {
    DeleteFileA(tmp);
    return 0;
  }
  return 1;
}

static DWORD WINAPI client_thread(LPVOID arg) {
  SOCKET client = (SOCKET)(uintptr_t)arg;
  char headers[8192];
  int got = 0;
  headers[0] = 0;
  while (got < (int)sizeof(headers) - 1) {
    int r = recv(client, headers + got, (int)sizeof(headers) - 1 - got, 0);
    if (r <= 0) {
      closesocket(client);
      return 0;
    }
    got += r;
    headers[got] = 0;
    if (strstr(headers, "\r\n\r\n")) break;
  }
  char *split = strstr(headers, "\r\n\r\n");
  if (!split) {
    closesocket(client);
    return 0;
  }
  int head = (int)(split - headers) + 4;
  char method[8] = {0}, url[1024] = {0};
  sscanf(headers, "%7s %1023s", method, url);
  char *q = strchr(url, '?');
  if (q) *q = 0;
  url_decode(url);
  if (strcmp(method, "POST") == 0 && strcmp(url, "/api/fleet") == 0) {
    int length = header_length(headers, "Content-Length:");
    if (length < 2 || length > 80 * 1024 * 1024) {
      reply(client, 413, "{\"ok\":false}");
      closesocket(client);
      return 0;
    }
    char *body = (char *)malloc((size_t)length);
    if (!body) {
      reply(client, 500, "{\"ok\":false}");
      closesocket(client);
      return 0;
    }
    int have = got - head;
    if (have > length) have = length;
    if (have > 0) memcpy(body, headers + head, (size_t)have);
    while (have < length) {
      int r = recv(client, body + have, length - have, 0);
      if (r <= 0) break;
      have += r;
    }
    int ok = have == length && write_fleet(body, length);
    free(body);
    reply(client, ok ? 200 : 500, ok ? "{\"ok\":true}" : "{\"ok\":false}");
  } else if (strcmp(method, "GET") == 0) {
    send_file(client, url);
  } else if (strcmp(method, "HEAD") == 0) {
    const char *msg = "HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n";
    send(client, msg, (int)strlen(msg), 0);
  } else {
    reply(client, 405, "{\"ok\":false}");
  }
  closesocket(client);
  return 0;
}

int main(void) {
  SetConsoleTitleW(L"Richelieu");
  SetConsoleOutputCP(65001);
  char exe[MAX_PATH];
  GetModuleFileNameA(NULL, exe, MAX_PATH);
  char *slash = strrchr(exe, '\\');
  if (!slash) return 1;
  *slash = 0;
  snprintf(g_root, sizeof(g_root), "%s", exe);

  WSADATA wsa;
  if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) {
    printf("Impossible de démarrer le réseau.\n");
    return 1;
  }
  SOCKET server = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
  struct sockaddr_in addr;
  memset(&addr, 0, sizeof(addr));
  addr.sin_family = AF_INET;
  addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  unsigned short port = 47321;
  int bound = 0;
  for (int i = 0; i < 20; i++) {
    addr.sin_port = htons((unsigned short)(port + i));
    if (bind(server, (struct sockaddr *)&addr, sizeof(addr)) == 0) {
      port = (unsigned short)(port + i);
      bound = 1;
      break;
    }
  }
  if (!bound || listen(server, 64) != 0) {
    printf("Impossible d'ouvrir le jeu.\n");
    return 1;
  }
  char url[64];
  snprintf(url, sizeof(url), "http://127.0.0.1:%u/", port);
  ShellExecuteA(NULL, "open", url, NULL, NULL, SW_SHOWNORMAL);
  printf("Richelieu est ouvert dans ton navigateur.\n");
  printf("Laisse cette fenêtre ouverte pendant que tu joues.\n");
  printf("Ferme-la pour quitter.\n\n%s\n", url);
  for (;;) {
    SOCKET client = accept(server, NULL, NULL);
    if (client == INVALID_SOCKET) continue;
    HANDLE thread = CreateThread(NULL, 0, client_thread, (LPVOID)(uintptr_t)client, 0, NULL);
    if (thread) CloseHandle(thread);
    else client_thread((LPVOID)(uintptr_t)client);
  }
}
