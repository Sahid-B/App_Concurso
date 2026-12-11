import { Component, type ReactNode } from 'react';

// Una actualización puede retirar un bundle que una pestaña antigua aún referencia.
export default class FeatureBoundary extends Component<{children: ReactNode}, {failed: boolean}> {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  render() {
    if (this.state.failed) return <section className="empty-state" role="alert">
      <h2>No pudimos abrir esta sección</h2>
      <p>Puede haberse actualizado la aplicación o interrumpido la conexión. Recarga para abrir la versión actual.</p>
      <button className="button button-primary" onClick={() => window.location.reload()}>Recargar aplicación</button>
    </section>;
    return this.props.children;
  }
}
