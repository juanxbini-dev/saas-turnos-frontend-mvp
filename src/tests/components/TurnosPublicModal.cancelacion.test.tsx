import { render, screen, fireEvent, within } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { TurnosPublicModal } from '../../components/turnos/TurnosPublicModal';

// fix/cancelacion-landing (9 dic 2026): una clienta no vio su turno más próximo para cancelar.
// La lista ahora trae los turnos con todos los profesionales, del más cercano al más lejano, y
// los que están a 24 hs o menos se muestran con el aviso en lugar del botón.

const getTurnosCliente = vi.fn();
const cancelarTurno = vi.fn();

vi.mock('../../services/public/turnoPublic.service', () => ({
  turnoPublicService: {
    getTurnosCliente: (...args: unknown[]) => getTurnosCliente(...args),
    cancelarTurno: (...args: unknown[]) => cancelarTurno(...args),
  },
}));

const HORA = 60 * 60 * 1000;

/** Fecha y hora en Argentina (UTC-3) a tantas horas de ahora */
function enHoras(horas: number): { fecha: string; hora: string } {
  const ar = new Date(Date.now() + horas * HORA - 3 * HORA);
  const iso = ar.toISOString();
  return { fecha: iso.slice(0, 10), hora: iso.slice(11, 16) };
}

const turno = (id: string, horas: number, extra: Record<string, unknown> = {}) => ({
  id, ...enHoras(horas), estado: 'confirmado', servicio: `Servicio ${id}`, profesional_nombre: 'Dani', ...extra,
});

function abrir(flujo: 'Consultar mis turnos' | 'Cancelar turno', turnos: unknown[]) {
  getTurnosCliente.mockResolvedValue({ data: { data: { cliente: { id: 'c1', nombre: 'Ana' }, turnos } } });
  render(
    <TurnosPublicModal isOpen onClose={() => {}} profesionalId="usr-1" profesionalNombre="Dani" empresaId="e-1" onReservar={() => {}} />
  );
  fireEvent.click(screen.getByRole('button', { name: flujo }));
  fireEvent.change(screen.getByPlaceholderText(/1134567890/), { target: { value: '2915550000' } });
  fireEvent.click(screen.getByText('Buscar'));
}

/** Tarjeta de un turno a partir del nombre del servicio */
const tarjeta = (servicio: string) => screen.getByText(servicio).closest('div.flex-col') as HTMLElement;

describe('TurnosPublicModal · cancelación', () => {
  beforeEach(() => { getTurnosCliente.mockReset(); cancelarTurno.mockReset(); });

  it('lista para cancelar: del más cercano al más lejano, con todos los profesionales', async () => {
    // El backend los manda del más nuevo al más viejo
    abrir('Cancelar turno', [
      turno('lejano', 24 * 30),
      turno('proximo', 24 * 3, { profesional_nombre: 'Flor' }),
      turno('pasado', -24 * 10, { estado: 'completado' }),
    ]);

    await screen.findByText('Servicio proximo');
    const servicios = screen.getAllByText(/^Servicio /).map((e) => e.textContent);
    expect(servicios).toEqual(['Servicio proximo', 'Servicio lejano']);
    expect(within(tarjeta('Servicio proximo')).getByText(/con Flor/)).toBeInTheDocument();
  });

  it('"Próximo turno" es el más cercano, no el más lejano', async () => {
    abrir('Consultar mis turnos', [turno('lejano', 24 * 30), turno('proximo', 24 * 3)]);

    await screen.findByText('Próximo turno');
    expect(screen.getByText('Servicio proximo')).toBeInTheDocument();
    expect(screen.queryByText('Servicio lejano')).not.toBeInTheDocument();
  });

  it('a menos de 24 hs: aparece con el aviso y sin botón de cancelar', async () => {
    abrir('Cancelar turno', [turno('lejano', 24 * 5), turno('manana', 10, { profesional_nombre: 'Flor' })]);

    await screen.findByText('Servicio manana');
    const cerca = tarjeta('Servicio manana');
    expect(within(cerca).getByText(/ya no se puede cancelar online\. Avisale a Flor/)).toBeInTheDocument();
    expect(within(cerca).queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
    expect(within(tarjeta('Servicio lejano')).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
  });

  it('a más de 24 hs se puede cancelar y la confirmación dice con quién es', async () => {
    cancelarTurno.mockResolvedValue({});
    abrir('Cancelar turno', [turno('t1', 48, { profesional_nombre: 'Flor' })]);

    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    expect(screen.getByText('Flor')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /confirm/i }));

    expect(await screen.findByText('Tu turno fue cancelado correctamente.')).toBeInTheDocument();
    expect(cancelarTurno).toHaveBeenCalledWith('t1', { empresa_id: 'e-1', telefono: '2915550000' });
  });
});
