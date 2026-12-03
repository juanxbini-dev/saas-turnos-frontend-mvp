import { AlertTriangle, Clock, OctagonAlert } from 'lucide-react';
import { SeccionCard } from '../CampaniaSeccion';
import type { CupoMails } from '../../../types/campanias.types';

// Medidor del plan de mails (backend/docs/limite-mails-plan.md): cuántos usó la
// campaña hoy y en el mes, y el aviso cuando falta poco o se llegó al límite.
// Los números y el estado los decide el backend; acá solo se muestran.

const fmt = new Intl.NumberFormat('es-AR');

// 'YYYY-MM-DD' → '1/1'. Sin Date: no hay huso que corra el día.
const diaMes = (fecha: string): string => {
  const [, mes, dia] = fecha.split('-').map(Number);
  return `${dia}/${mes}`;
};

// El día del proveedor de mails se reinicia a medianoche UTC: 21:00 de Argentina
const horaAR = (iso: string): string =>
  new Intl.DateTimeFormat('es-AR', {
    hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Argentina/Buenos_Aires',
  }).format(new Date(iso));

export function textoAvisoCupo(cupo: CupoMails, activa: boolean): string | null {
  const vuelve = diaMes(cupo.reinicia_mes);
  switch (cupo.estado) {
    case 'limite_mes':
      return activa
        ? `Se llegó al límite de mails del mes. La campaña espera y sigue sola el ${vuelve}: no se pierde ningún contacto.`
        : `Se llegó al límite de mails del mes. Vuelve a haber lugar el ${vuelve}.`;
    case 'limite_dia':
      return activa ? 'Por hoy no salen más mails. Mañana sigue sola.' : 'Por hoy no quedan mails. Mañana vuelve a haber lugar.';
    case 'por_llegar':
      return `Quedan ${fmt.format(cupo.mes.restante)} mails para la campaña este mes. Si se terminan, espera hasta el ${vuelve}.`;
    default:
      return null;
  }
}

const ESTILOS = {
  limite_mes: { clase: 'bg-red-50 border-red-200 text-red-700', barra: 'bg-red-500', Icono: OctagonAlert },
  limite_dia: { clase: 'bg-blue-50 border-blue-200 text-blue-800', barra: 'bg-blue-500', Icono: Clock },
  por_llegar: { clase: 'bg-yellow-50 border-yellow-200 text-yellow-800', barra: 'bg-yellow-500', Icono: AlertTriangle },
} as const;

interface BarraProps {
  titulo: string;
  usados: number;
  maximo: number | null;
  detalle: string;
  color: string;
}

function Barra({ titulo, usados, maximo, detalle, color }: BarraProps) {
  const porcentaje = maximo === null ? null : maximo === 0 ? 100 : Math.min(100, (usados / maximo) * 100);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-gray-600">{titulo}</span>
        <span className="font-semibold text-gray-900 whitespace-nowrap">
          {fmt.format(usados)}{maximo !== null && ` de ${fmt.format(maximo)}`}
        </span>
      </div>
      {porcentaje !== null && maximo !== null && (
        <div
          className="h-2 mt-1.5 rounded-full bg-gray-100 overflow-hidden"
          role="progressbar"
          aria-label={titulo}
          aria-valuemin={0}
          aria-valuemax={maximo}
          aria-valuenow={Math.min(usados, maximo)}
        >
          <div className={`h-full rounded-full ${color}`} style={{ width: `${porcentaje}%` }} />
        </div>
      )}
      <p className="text-xs text-gray-500 mt-1.5">{detalle}</p>
    </div>
  );
}

export function MedidorMails({ cupo, activa }: { cupo: CupoMails; activa: boolean }) {
  const aviso = textoAvisoCupo(cupo, activa);
  const estilo = cupo.estado === 'ok' ? null : ESTILOS[cupo.estado];
  const colorDia = cupo.estado === 'limite_dia' ? ESTILOS.limite_dia.barra : 'bg-gray-900';
  const colorMes = cupo.estado === 'limite_mes' || cupo.estado === 'por_llegar' ? ESTILOS[cupo.estado].barra : 'bg-gray-900';
  const otros = cupo.mes.otros;

  return (
    <SeccionCard titulo="Mails disponibles">
      <div className="space-y-4" data-testid="medidor-mails">
        {aviso && estilo && (
          <div className={`flex items-start gap-2 border rounded-lg px-3 py-2 text-sm ${estilo.clase}`} role="status" data-testid="aviso-cupo">
            <estilo.Icono size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p>{aviso}</p>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
          <Barra
            titulo="Campaña hoy"
            usados={cupo.dia.usados}
            maximo={cupo.dia.maximo}
            detalle={cupo.dia.maximo === null ? 'Sin límite por día' : `Se reinicia a las ${horaAR(cupo.reinicia_dia_at)}`}
            color={colorDia}
          />
          <Barra
            titulo="Campaña este mes"
            usados={cupo.mes.usados}
            maximo={cupo.mes.maximo}
            detalle={`Quedan ${fmt.format(cupo.mes.restante)} hasta el ${diaMes(cupo.reinicia_mes)}`}
            color={colorMes}
          />
        </div>
        <p className="text-xs text-gray-500">
          El plan permite {cupo.dia.limite !== null && `${fmt.format(cupo.dia.limite)} mails por día y `}{fmt.format(cupo.mes.limite)} por mes.
          {' '}Una parte queda reservada para los códigos que mandás desde Beneficios
          {otros > 0 && ` (${fmt.format(otros)} este mes)`}.
        </p>
      </div>
    </SeccionCard>
  );
}
