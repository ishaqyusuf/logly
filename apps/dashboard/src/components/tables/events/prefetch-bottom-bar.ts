export function prefetchBottomBar() {
  void import("./bottom-bar").catch(() => {});
}
