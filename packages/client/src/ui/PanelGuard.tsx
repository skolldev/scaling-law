import { Component, type ReactNode } from "react";
import { t } from "../strings/index.js";

interface Props {
  name: string;
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Keeps one failing panel from blanking the whole page. The sim runs in the
 * worker, so the game goes on; the panel shows the error and can retry.
 */
export class PanelGuard extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error): void {
    console.error(`${this.props.name} panel failed`, error);
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <section className="panel" aria-label={this.props.name}>
        <h2>{this.props.name}</h2>
        <p className="bad small">{t("panel.error")}</p>
        <p className="muted small">{error.message}</p>
        <button onClick={() => this.setState({ error: null })}>{t("panel.retry")}</button>
      </section>
    );
  }
}
