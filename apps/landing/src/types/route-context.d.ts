type RouteContext<T extends string = string> = {
  params: Promise<Record<string, string | string[]>>;
};