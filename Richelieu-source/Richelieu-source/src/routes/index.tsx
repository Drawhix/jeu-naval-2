import { createFileRoute } from "@tanstack/react-router";
import { GameScreen } from "@/game/Game";

export const Route = createFileRoute("/")({ component: GameScreen });
