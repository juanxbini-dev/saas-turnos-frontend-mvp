// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MedidorMails } from '../../components/campanias/listaVieja/MedidorMails';
import { crearConfigListaViejaSchema } from '../../components/campanias/listaVieja/CampaniaConfigListaVieja';
import type { CupoMails } from '../../types/campanias.types';

// Medidor del plan de mails (backend/docs/limite-mails-plan.md)

afterEach(cleanup);

const cupo = (extra: Partial<CupoMails> = {}): CupoMails => ({
  estado: 'ok',
  dia: { usados: 12, maximo: 90, restante: 78, limite: 100, otros: 0 },
  mes: { usados: 420, maximo: 2800, restante: 2380, limite: 3000, otros: 0 },
  reinicia_dia_at: '2026-12-04T00:00:00.000Z',
  reinicia_mes: '2027-01-01',
  tope_diario_maximo: 90,
  ...extra,
});

describe('MedidorMails', () => {
  it('muestra usados y máximos de hoy y del mes, sin aviso', () => {
    render(<MedidorMails cupo={cupo()} activa />);
    const texto = screen.getByTestId('medidor-mails').textContent;
    expect(texto).toContain('12 de 90');
    expect(texto).toContain('420 de 2.800');
    expect(texto).toContain('Se reinicia a las 21:00');
    expect(texto).toContain('Quedan 2.380 hasta el 1/1');
    expect(screen.getByRole('progressbar', { name: 'Campaña hoy' }).getAttribute('aria-valuenow')).toBe('12');
    expect(screen.queryByTestId('aviso-cupo')).toBeNull();
  });

  it.each([
    ['por_llegar', true, 'Quedan 2.380 mails para la campaña este mes'],
    ['limite_dia', true, 'Mañana sigue sola'],
    ['limite_mes', true, 'sigue sola el 1/1'],
    ['limite_mes', false, 'Vuelve a haber lugar el 1/1'],
  ] as const)('aviso con %s (encendida: %s)', (estado, activa, esperado) => {
    render(<MedidorMails cupo={cupo({ estado })} activa={activa} />);
    expect(screen.getByTestId('aviso-cupo').textContent).toContain(esperado);
  });

  it('un plan sin límite diario no muestra barra del día', () => {
    render(<MedidorMails cupo={cupo({ dia: { usados: 300, maximo: null, restante: null, limite: null, otros: 0 } })} activa />);
    expect(screen.queryByRole('progressbar', { name: 'Campaña hoy' })).toBeNull();
    expect(screen.getByTestId('medidor-mails').textContent).toContain('Sin límite por día');
  });
});

describe('tope diario según el plan', () => {
  it('con máximo 90 rechaza 91 y dice hasta cuánto', () => {
    const schema = crearConfigListaViejaSchema('50', 90);
    expect(schema.safeParse({ tope_diario: '90', dias_recordatorio: '10' }).success).toBe(true);
    const r = schema.safeParse({ tope_diario: '91', dias_recordatorio: '10' });
    expect(r.success ? '' : r.error.issues[0].message).toBe('Poné un número entre 1 y 90');
  });
});
