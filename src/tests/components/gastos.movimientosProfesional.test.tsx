import React from 'react';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { GastosPorProfesional } from '../../components/gastos/GastosPorProfesional';
import { formatMoneda } from '../../components/gastos/gastos.utils';
import type { GastosDetalleMes, GastosMovimientosProfesional, GastosProfesionalMes } from '../../types/gastos.types';

// Desplegable de "Por profesional": tocar una persona muestra sus turnos y productos
// del mes y si la suma coincide con la fila.

const getMovimientosProfesional = vi.fn();

vi.mock('../../services/gastos.service', () => ({
  gastosService: {
    getMovimientosProfesional: (...a: unknown[]) => getMovimientosProfesional(...a),
  },
}));

const plano = (s: string) => s.replace(/\s+/g, ' ').trim();
const moneda = (n: number) => plano(formatMoneda(n));
const texto = (el: Element | null) => plano(el?.textContent ?? '');

const PERIODO = '2026-11';

const prof = (over: Partial<GastosProfesionalMes>): GastosProfesionalMes => ({
  profesional_id: 'p', nombre: 'X', avatar_url: null, es_duenio: false, activo: true,
  facturado_servicios: 0, facturado_productos: 0, facturado: 0,
  a_pagar_servicios: 0, a_pagar_productos: 0, a_pagar: 0, ganancia_salon: 0,
  turnos_cobrados: 0, canjes: 0, unidades_vendidas: 0, pendiente_cobro: 0, cuenta_en_gastos: true,
  ...over,
});

const ANA = prof({ profesional_id: 'p-ana', nombre: 'Ana', facturado: 15000, a_pagar: 4500, ganancia_salon: 10500, turnos_cobrados: 2, unidades_vendidas: 1 });
const DANI = prof({ profesional_id: 'p-dani', nombre: 'Dani', es_duenio: true, facturado: 20000, ganancia_salon: 20000, turnos_cobrados: 1 });

const DETALLE: GastosDetalleMes = {
  periodo: PERIODO,
  ingresos: { servicios: 30000, productos: 5000, total: 35000, turnos_cobrados: 3, productos_vendidos: 1, pendiente_cobro: 0, cargados: 0 },
  profesionales: [DANI, ANA],
  totales: { facturado: 35000, a_pagar: 4500, ganancia_salon: 30500, facturado_duenio: 20000, facturado_excluido: 0 },
  productos: { costo_vendido: 0, costo_canjes: 0, unidades: 1 },
  a_pagar_total: 4500,
  comisiones_total: 4500,
} as GastosDetalleMes;

const MOV_ANA: GastosMovimientosProfesional = {
  periodo: PERIODO,
  profesional_id: 'p-ana',
  es_duenio: false,
  turnos: [
    { turno_id: 't1', fecha: '2026-11-03', hora: '10:00', cliente: 'Laura', servicio: 'Corte', metodo_pago: 'efectivo', facturado: 6000, a_pagar: 2400, comision_cancelada: false },
    { turno_id: 't2', fecha: '2026-11-05', hora: '15:30', cliente: 'Marta', servicio: 'Color', metodo_pago: 'transferencia', facturado: 4000, a_pagar: 0, comision_cancelada: true },
  ],
  productos: [
    { venta_id: 'v1', fecha: '2026-11-05', producto: 'Shampoo', cantidad: 2, cliente: 'Marta', metodo_pago: 'tarjeta', facturado: 5000, a_pagar: 2100 },
  ],
  totales: { facturado: 15000, a_pagar: 4500 },
};

const tabla = () => screen.getByTestId('por-profesional-tabla');

describe('GastosPorProfesional: desplegable de turnos y productos', () => {
  beforeEach(() => {
    getMovimientosProfesional.mockReset();
  });

  it('arranca cerrado y no pide nada', () => {
    render(<GastosPorProfesional detalle={DETALLE} isLoading={false} />);
    const boton = within(within(tabla()).getByTestId('prof-fila-p-ana')).getByTestId('prof-toggle');
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('prof-mov-p-ana')).not.toBeInTheDocument();
    expect(getMovimientosProfesional).not.toHaveBeenCalled();
  });

  it('al tocar la persona muestra sus turnos y productos y que la suma coincide', async () => {
    getMovimientosProfesional.mockResolvedValue(MOV_ANA);
    render(<GastosPorProfesional detalle={DETALLE} isLoading={false} />);

    fireEvent.click(within(within(tabla()).getByTestId('prof-fila-p-ana')).getByTestId('prof-toggle'));

    const panel = await within(tabla()).findByTestId('prof-mov-p-ana');
    await within(panel).findByTestId('mov-profesional');
    expect(getMovimientosProfesional).toHaveBeenCalledWith(PERIODO, 'p-ana');
    // La tabla y las cards comparten el pedido
    expect(getMovimientosProfesional).toHaveBeenCalledTimes(1);

    const turnos = within(panel).getAllByTestId('mov-turno');
    expect(turnos).toHaveLength(2);
    expect(texto(turnos[0])).toContain('Laura · Corte');
    expect(texto(turnos[0])).toContain('03/11 · 10:00 · Efectivo');
    expect(texto(turnos[0])).toContain(`a pagarle ${moneda(2400)}`);
    expect(texto(turnos[1])).toContain('comisión cancelada');

    const productos = within(panel).getAllByTestId('mov-producto');
    expect(texto(productos[0])).toContain('Shampoo × 2');

    expect(within(panel).getByTestId('mov-cierra')).toHaveAttribute('data-cierra', 'si');
    expect(texto(within(panel).getByTestId('mov-suma'))).toContain(`Suma: ${moneda(15000)} · a pagarle ${moneda(4500)}`);
  });

  it('si la suma no da la fila, lo avisa', async () => {
    getMovimientosProfesional.mockResolvedValue({ ...MOV_ANA, totales: { facturado: 15000, a_pagar: 4000 } });
    render(<GastosPorProfesional detalle={DETALLE} isLoading={false} />);

    fireEvent.click(within(within(tabla()).getByTestId('prof-fila-p-ana')).getByTestId('prof-toggle'));

    const panel = await within(tabla()).findByTestId('prof-mov-p-ana');
    const aviso = await within(panel).findByTestId('mov-cierra');
    expect(aviso).toHaveAttribute('data-cierra', 'no');
  });

  it('al dueño no se le paga: las líneas dicen "no se le paga"', async () => {
    getMovimientosProfesional.mockResolvedValue({
      periodo: PERIODO, profesional_id: 'p-dani', es_duenio: true,
      turnos: [{ turno_id: 't9', fecha: '2026-11-10', hora: '11:00', cliente: 'Sofi', servicio: 'Corte', metodo_pago: 'efectivo', facturado: 20000, a_pagar: 0, comision_cancelada: false }],
      productos: [],
      totales: { facturado: 20000, a_pagar: 0 },
    });
    render(<GastosPorProfesional detalle={DETALLE} isLoading={false} />);

    fireEvent.click(within(within(tabla()).getByTestId('prof-fila-p-dani')).getByTestId('prof-toggle'));

    const panel = await within(tabla()).findByTestId('prof-mov-p-dani');
    const turno = await within(panel).findByTestId('mov-turno');
    expect(texto(turno)).toContain('no se le paga');
    expect(within(panel).getByTestId('mov-cierra')).toHaveAttribute('data-cierra', 'si');
    expect(within(panel).getByText('Sin productos vendidos este mes.')).toBeInTheDocument();
  });

  it('si falla, muestra el error y deja reintentar', async () => {
    getMovimientosProfesional.mockRejectedValueOnce(new Error('x')).mockResolvedValue(MOV_ANA);
    render(<GastosPorProfesional detalle={DETALLE} isLoading={false} />);

    fireEvent.click(within(within(tabla()).getByTestId('prof-fila-p-ana')).getByTestId('prof-toggle'));
    const panel = await within(tabla()).findByTestId('prof-mov-p-ana');
    const error = await within(panel).findByTestId('mov-error');

    fireEvent.click(within(error).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(within(panel).getAllByTestId('mov-turno')).toHaveLength(2));
  });

  it('se cierra al volver a tocar', async () => {
    getMovimientosProfesional.mockResolvedValue(MOV_ANA);
    render(<GastosPorProfesional detalle={DETALLE} isLoading={false} />);
    const boton = within(within(tabla()).getByTestId('prof-fila-p-ana')).getByTestId('prof-toggle');

    fireEvent.click(boton);
    await within(tabla()).findByTestId('prof-mov-p-ana');
    expect(boton).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(boton);
    expect(within(tabla()).queryByTestId('prof-mov-p-ana')).not.toBeInTheDocument();
  });
});
