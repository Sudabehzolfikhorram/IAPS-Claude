import { Component, type ReactNode } from "react";

/** Keeps one failing island from blanking the whole screen. */
export class Guard extends Component<{ children: ReactNode; name: string; quiet?: boolean }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) { console.error(`[gozargah:${this.props.name}]`, err); }
  render() {
    if (!this.state.err) return this.props.children;
    if (this.props.quiet) return null;
    return (
      <div role="alert" className="island pointer-events-auto absolute left-1/2 top-24 z-30 -translate-x-1/2 px-4 py-3 text-[13px]">
        این بخش با خطا روبه‌رو شد.{" "}
        <button className="font-bold text-brand underline" onClick={() => this.setState({ err: null })}>دوباره امتحان کنید</button>
      </div>
    );
  }
}
