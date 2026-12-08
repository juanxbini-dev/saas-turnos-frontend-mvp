import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button } from '../ui';
import { formatDiaMes, formatMoneda } from './gastos.utils';
import { gastosService } from '../../services/gastos.service';
import type { GastosMovimientosProfesional as Movimientos } from '../../types/gastos.types';

// Desplegable de una fila de "Por profesional": cada turno y producto cobrado del
// mes que suma a su "Facturó" y a su "Hay que pagarle", para que el dueño controle
// que lo que paga concuerda. Abajo, la suma y si cierra con la fila.

interface Props {
  periodo: string;
  profesionalId: string | null;
  esDuenio: boolean;
  // Los números de la fila: la suma de las líneas tiene que dar esto
  facturado: number;
  aPagar: number;
}

const METODOS: Record<string, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
  debito: 'Débito',
  credito: 'Crédito',
  mercadopago: 'Mercado Pago',
  canje: 'Canje',
};
const metodo = (m: string) => METODOS[m] ?? (m ? m.charAt(0).toUpperCase() + m.slice(1) : '');

const centavos = (n: number) => Math.round(n * 100);

// La tabla (escritorio) y las cards (celular) están las dos en el DOM: si se abre la
// misma fila, comparten el pedido en vuelo en lugar de pedir dos veces.
const enVuelo = new Map<string, Promise<Movimientos>>();
function pedir(periodo: string, profesionalId: string | null): Promise<Movimientos> {
  const k = `${periodo}:${profesionalId ?? ''}`;
  let pedido = enVuelo.get(k);
  if (!pedido) {
    pedido = gastosService.getMovimientosProfesional(periodo, profesionalId).finally(() => enVuelo.delete(k));
    enVuelo.set(k, pedido);
  }
  return pedido;
}

const Linea: React.FC<{
  titulo: string;
  detalle: string;
  facturado: number;
  aPagar: React.ReactNode;
  testId: string;
}> = ({ titulo, detalle, facturado, aPagar, testId }) => (
  <li className="flex items-start justify-between gap-3 py-1.5" data-testid={testId}>
    <div className="min-w-0">
      <div className="text-sm text-gray-900 truncate">{titulo}</div>
      <div className="text-xs text-gray-500">{detalle}</div>
    </div>
    <div className="text-right shrink-0">
      <div className="text-sm tabular-nums text-gray-900" data-testid="mov-facturo">{formatMoneda(facturado)}</div>
      <div className="text-xs tabular-nums text-gray-500" data-testid="mov-pagarle">{aPagar}</div>
    </div>
  </li>
);

export const GastosMovimientosProfesional: React.FC<Props> = ({ periodo, profesionalId, esDuenio, facturado, aPagar }) => {
  const [datos, setDatos] = useState<Movimientos | null>(null);
  const [error, setError] = useState(false);

  const cargar = useCallback(() => {
    let vigente = true;
    setError(false);
    setDatos(null);
    pedir(periodo, profesionalId)
      .then((d) => { if (vigente) setDatos(d); })
      .catch(() => { if (vigente) setError(true); });
    return () => { vigente = false; };
  }, [periodo, profesionalId]);

  useEffect(() => cargar(), [cargar]);

  if (error) {
    return (
      <div className="flex items-center gap-2 py-2 text-sm text-gray-700" role="alert" data-testid="mov-error">
        <AlertTriangle size={16} className="text-red-500 shrink-0" aria-hidden="true" />
        No se pudo cargar el detalle.
        <Button size="sm" variant="secondary" onClick={() => cargar()}>Reintentar</Button>
      </div>
    );
  }

  if (!datos) {
    return <div className="h-16 rounded-lg bg-gray-100 animate-pulse" data-testid="mov-cargando" />;
  }

  const textoPagar = (monto: number, cancelada = false) => {
    if (esDuenio) return 'no se le paga';
    if (cancelada) return 'comisión cancelada';
    return `a pagarle ${formatMoneda(monto)}`;
  };

  const cierra = centavos(datos.totales.facturado) === centavos(facturado) && centavos(datos.totales.a_pagar) === centavos(aPagar);

  return (
    <div className="space-y-3 text-left" data-testid="mov-profesional">
      <section>
        <h4 className="text-xs font-semibold text-gray-500 uppercase">Turnos ({datos.turnos.length})</h4>
        {datos.turnos.length === 0 ? (
          <p className="text-xs text-gray-500 py-1">Sin turnos cobrados este mes.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {datos.turnos.map((t) => (
              <Linea
                key={t.turno_id}
                testId="mov-turno"
                titulo={`${t.cliente} · ${t.servicio}`}
                detalle={[formatDiaMes(t.fecha), t.hora, metodo(t.metodo_pago)].filter(Boolean).join(' · ')}
                facturado={t.facturado}
                aPagar={textoPagar(t.a_pagar, t.comision_cancelada)}
              />
            ))}
          </ul>
        )}
      </section>

      <section>
        <h4 className="text-xs font-semibold text-gray-500 uppercase">Productos ({datos.productos.length})</h4>
        {datos.productos.length === 0 ? (
          <p className="text-xs text-gray-500 py-1">Sin productos vendidos este mes.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {datos.productos.map((p) => (
              <Linea
                key={p.venta_id}
                testId="mov-producto"
                titulo={`${p.producto}${p.cantidad > 1 ? ` × ${p.cantidad}` : ''}`}
                detalle={[formatDiaMes(p.fecha), p.cliente, metodo(p.metodo_pago)].filter(Boolean).join(' · ')}
                facturado={p.facturado}
                aPagar={textoPagar(p.a_pagar)}
              />
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-2 text-sm" data-testid="mov-suma">
        <span className={`inline-flex items-center gap-1 text-xs ${cierra ? 'text-green-700' : 'text-amber-700'}`} data-testid="mov-cierra" data-cierra={cierra ? 'si' : 'no'}>
          {cierra ? <CheckCircle2 size={14} aria-hidden="true" /> : <AlertTriangle size={14} aria-hidden="true" />}
          {cierra ? 'La suma coincide con la fila' : 'La suma no coincide con la fila: avisá para revisarlo'}
        </span>
        <span className="tabular-nums text-gray-900">
          Suma: <strong>{formatMoneda(datos.totales.facturado)}</strong>
          {!esDuenio && <> · a pagarle <strong>{formatMoneda(datos.totales.a_pagar)}</strong></>}
        </span>
      </div>
    </div>
  );
};
