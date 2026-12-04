export function RouteLabel({ route }: { route: string | null }) {
  return route === null ? (
    <span className="italic text-muted-foreground">(no route)</span>
  ) : (
    <span className="font-mono" title={route}>
      {route}
    </span>
  );
}
