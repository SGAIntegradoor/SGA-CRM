import { getConciliacionPolizasByQuery } from "./getConciliacionPolizasByQuery";

const normalizeText = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const pickFirstValue = (sources = []) => {
  for (const value of sources) {
    if (value !== null && value !== undefined && `${value}`.trim() !== "") {
      return value;
    }
  }

  return "N/A";
};

const toQueryFilters = (filters) => ({
  criteria_busqueda: "2",
  no_poliza: filters.poliza?.trim() || "",
  aseguradora: filters.aseguradora || "",
  ramo: filters.ramo || "",
  financiada_por: filters.financieras || "",
  nombre_asegurado: filters.nombreAsegurado?.trim() || "",
  tipo_expedicion: filters.tipoexpedicion || "",
  estado_conciliacion: filters.estadoconciliacion || "",
  tipo_fecha_busqueda:
    filters.fechainiciovigdesde && filters.fechafinvighasta ? "1" : "",
  desde: filters.fechainiciovigdesde || "",
  hasta: filters.fechafinvighasta || "",
});

const normalizeQueryRows = (queryResponse) => {
  if (Array.isArray(queryResponse)) {
    return queryResponse;
  }

  if (Array.isArray(queryResponse?.data)) {
    return queryResponse.data;
  }

  return [];
};

const normalizeArrayField = (value) => (Array.isArray(value) ? value : []);

const buildQueryMap = (rows = []) => {
  const byAnexo = new Map();
  const byComposite = new Map();

  rows.forEach((row) => {
    if (row?.id_anexo_poliza) {
      byAnexo.set(String(row.id_anexo_poliza), row);
    }

    const compositeKey = `${row?.id_poliza ?? ""}-${row?.no_certificado ?? ""}`;
    byComposite.set(compositeKey, row);
  });

  return { byAnexo, byComposite };
};

const computeEstadoConciliacion = (row) => {
  const conciliaciones = normalizeArrayField(row.conciliaciones);
  const primaNeta = Number(String(row.prima_neta_poliza ?? "0").replace(/[^\d.]/g, ""));

  if (primaNeta <= 0 || conciliaciones.length === 0) {
    return "Pendiente";
  }

  const totalPlanilla = conciliaciones.reduce(
    (sum, c) => sum + Number(String(c.prima_planilla ?? "0").replace(/[^\d.]/g, "")),
    0,
  );

  return primaNeta - totalPlanilla <= 1000 ? "Conciliada" : "Pendiente";
};

const formatPercent = (value) => {
  if (value === null || value === undefined || `${value}`.trim() === "") {
    return "N/A";
  }

  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return value;
  }

  return `${numeric}%`;
};

const formatCurrency = (value) => {
  if (value === null || value === undefined || `${value}`.trim() === "") {
    return "N/A";
  }

  if (typeof value === "string" && value.trim() === "N/A") {
    return "N/A";
  }

  const normalizedValue = Number(
    String(value)
      .replace(/\$/g, "")
      .replace(/\s/g, "")
      .replace(/\./g, "")
      .replace(/,/g, "."),
  );

  if (!Number.isFinite(normalizedValue)) {
    return value;
  }

  return normalizedValue.toLocaleString("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
};

const matchesTextFilter = (row, filters) => {
  if (!filters.nombreAsegurado?.trim()) {
    return true;
  }

  const term = normalizeText(filters.nombreAsegurado);
  return [
    row.asegurado,
    row.tomador,
    row.asesor_freelance,
    row.asesor_ganador,
    row.asesor_10,
    row.asesor_principiante,
  ].some((value) => normalizeText(value).includes(term));
};

const matchesTipoExpedicion = (row, filters) => {
  if (!filters.tipoexpedicion) {
    return true;
  }

  const byId = {
    1: "nueva",
    2: "renovacion",
    3: "modificacion",
    4: "cancelacion",
  };

  return normalizeText(row.tipo) === byId[String(filters.tipoexpedicion)];
};

const matchesEstadoConciliacion = (row, filters) => {
  if (!filters.estadoconciliacion) {
    return true;
  }

  const byId = {
    1: "pendiente",
    2: "conciliada",
  };

  return (
    normalizeText(row.estado_conciliacion) ===
    byId[String(filters.estadoconciliacion)]
  );
};

export const getConciliacionPolizas = async (filters) => {
  const queryResponse = await getConciliacionPolizasByQuery(
    toQueryFilters(filters),
  );
  const queryRows = normalizeQueryRows(queryResponse);
  const baseRows = queryRows;
  const queryMap = buildQueryMap(queryRows);

  const mergedRows = baseRows.map((row) => {
    const queryRow =
      queryMap.byAnexo.get(String(row.id_anexo_poliza)) ||
      queryMap.byComposite.get(`${row.id_poliza ?? ""}-${row.anexo ?? ""}`) ||
      {};

    const estadoConciliacion = computeEstadoConciliacion(queryRow);
    const isCancellation =
      normalizeText(row.tipo_expedicion) === "cancelacion" ||
      String(row.tipo_certificado ?? "").trim() === "4" ||
      normalizeText(queryRow.tipo_certificado_desc) === "cancelacion";

    const lastConciliacion = (() => {
      const concs = normalizeArrayField(queryRow.conciliaciones);
      return concs.length > 0 ? concs[concs.length - 1] : null;
    })();

    return {
      id: row.id_anexo_poliza,
      id_poliza: row.id_poliza,
      id_anexo_poliza: row.id_anexo_poliza,
      id_remision: pickFirstValue([row.id_remision, queryRow.id_remision]),
      fecha_expedicion: pickFirstValue([
        row.fecha_expedicion,
        queryRow.fecha_exp_poliza,
      ]),
      total_pagos: formatCurrency(pickFirstValue([row.total_pagos, queryRow.total_pagos]))  ,
      ramo: pickFirstValue([row.ramo, queryRow.nombre_ramo]),
      poliza: pickFirstValue([row.poliza, queryRow.no_poliza]),
      certificado: pickFirstValue([row.anexo, queryRow.no_certificado]),
      tomador: pickFirstValue([
        row.nombre_tomador,
        queryRow.nombre_completo_tomador,
      ]),
      documento_tomador: pickFirstValue([
        row.documento_tomador,
        queryRow.numero_documento_tomador,
      ]),
      placa: pickFirstValue([row.placa, queryRow.placa_veh_poliza]),
      asistencia: formatCurrency(pickFirstValue([
        row.asistencia,
        queryRow.asistencias_otros_poliza,
      ])),
      prima_sin_iva: formatCurrency(
        pickFirstValue([row.prima_neta, queryRow.prima_neta_poliza]),
      ),
      gastos: formatCurrency(
        pickFirstValue([row.gastos_expedicion, queryRow.gastos_expedicion_poliza]),
      ),
      iva: formatCurrency(pickFirstValue([row.iva, queryRow.iva_poliza])),
      valor_total: formatCurrency(
        pickFirstValue([row.valor_total, queryRow.valor_total_poliza]),
      ),
      inicio_vig: pickFirstValue([
        row.fecha_inicio_vigencia,
        queryRow.fecha_inicio_vig_poliza,
      ]),
      compania: pickFirstValue([row.aseguradora, queryRow.nombre_aseguradora]),
      tipo: pickFirstValue([
        row.tipo_expedicion,
        queryRow.tipo_certificado_desc,
      ]),
      tipo_certificado: pickFirstValue([
        row.tipo_certificado,
        queryRow.tipo_certificado,
      ]),
      fecha_cancelacion: pickFirstValue([
        row.fecha_cancelacion,
        queryRow.fecha_cancelacion_poliza,
      ]),
      asesor_freelance: pickFirstValue([
        queryRow.nombre_asesor_freelance,
        row.nombre_asesor_freelance,
      ]),
      asesor_ganador: pickFirstValue([
        queryRow.nombre_asesor_ganador,
        row.nombre_asesor_ganador,
      ]),
      asesor_10: pickFirstValue([
        queryRow.nombre_asesor_10,
        row.nombre_asesor_10,
      ]),
      asesor_principiante: pickFirstValue([
        queryRow.nombre_asesor_principiante,
        row.nombre_asesor_principiante,
      ]),
      gerente_general: pickFirstValue([
        queryRow.nombre_gerente_general,
        row.nombre_gerente_general,
      ]),
      unidad_negocio: pickFirstValue([
        row.unidad_negocio,
        queryRow.nombre_unidad_negocio,
      ]),
      forma_pago: pickFirstValue([row.forma_de_pago, queryRow.forma_pago_desc]),
      financiera: pickFirstValue([row.financiera, queryRow.nombre_financiera]),
      cuotas: pickFirstValue([row.cuotas, queryRow.no_cuotas]),
      estado_cartera: pickFirstValue([
        row.estado_cartera,
        queryRow.estado_cartera,
      ]),
      estado_conciliacion: estadoConciliacion,
      numero_factura: pickFirstValue([
        queryRow.numero_factura,
        queryRow.no_factura,
        queryRow.factura,
      ]),
      porcentaje_comision: formatPercent(
        pickFirstValue([
          row.porcentaje_comision_pct,
          queryRow.porcentaje_comision_pct,
          queryRow.porcentaje_comision,
        ]),
      ),
      prima_planilla: formatCurrency(
        pickFirstValue([queryRow.prima_planilla, row.prima_sin_iva_asistencia]),
      ),
      fecha_conciliacion: pickFirstValue([
        queryRow.fecha_conciliacion,
        queryRow.fecha_conciliado,
      ]),
      // Prima base parametrizada (aplica_sobre) para cálculos en los modales
      valor_prima_sin_iva: queryRow.valor_prima_sin_iva ?? null,
      aplica_sobre: queryRow.aplica_sobre ?? 1,
      saldo: (() => {
        // El backend ya descuenta contra la prima base según aplica_sobre
        // (Bolívar suma asistencias, AXA suma gastos de expedición).
        if (queryRow.saldo_conciliacion != null) {
          return formatCurrency(queryRow.saldo_conciliacion);
        }

        const primaBase = Number(
          String(
            queryRow.valor_prima_sin_iva ?? queryRow.prima_neta_poliza ?? "0",
          ).replace(/[^\d.]/g, ""),
        );
        const totalPlanilla = normalizeArrayField(queryRow.conciliaciones).reduce(
          (sum, c) => sum + Number(String(c.prima_planilla ?? "0").replace(/[^\d.]/g, "")),
          0,
        );
        const diff = primaBase - totalPlanilla;
        return formatCurrency(diff >= 0 ? diff : 0);
      })(),
      comision_recibida: formatCurrency(
        pickFirstValue([
          queryRow.comision_recibida,
          queryRow.valor_comision_recibida,
          row.valor_comision,
        ]),
      ),
      valor_cancelacion: (() => {
        if (isCancellation && lastConciliacion?.prima_planilla != null) {
          const raw = Math.abs(
            Number(String(lastConciliacion.prima_planilla).replace(/[^\d.]/g, "")),
          );
          return Number.isFinite(raw) && raw > 0 ? formatCurrency(-raw) : "N/A";
        }
        return formatCurrency(
          pickFirstValue([queryRow.valor_cancelacion, isCancellation ? row.valor_total : null]),
        );
      })(),
      porcentaje_cancelacion: (() => {
        if (isCancellation && lastConciliacion?.porcentaje_comision != null) {
          const raw = Math.abs(Number(lastConciliacion.porcentaje_comision));
          return Number.isFinite(raw) ? `-${raw}%` : "N/A";
        }
        return formatPercent(
          pickFirstValue([
            queryRow.porcentaje_cancelacion,
            isCancellation ? row.porcentaje_comision_pct : null,
          ]),
        );
      })(),
      pago_financieras: formatCurrency(
        pickFirstValue([
          queryRow.pago_financieras,
          queryRow.valor_pago_financiera,
          queryRow.pagos_financieras_con,
        ]),
      ),
      pagos_financieras_con: pickFirstValue([
        queryRow.pagos_financieras_con,
        queryRow.pago_financieras,
        queryRow.valor_pago_financiera,
      ]),
      asegurado: pickFirstValue([
        row.asegurado,
        queryRow.nombre_completo_asegurado,
      ]),
      conciliaciones: normalizeArrayField(queryRow.conciliaciones),
      historial_conciliaciones: normalizeArrayField(
        queryRow.historial_conciliaciones,
      ),
      razon_cancelacion: pickFirstValue([
        queryRow.razon_cancelacion,
        row.razon_cancelacion,
      ]),
      comentarios_conciliacion: normalizeArrayField(
        queryRow.comentarios_conciliacion,
      ),
      accion: "Conciliar",
    };
  });

  return mergedRows.filter(
    (row) =>
      matchesTextFilter(row, filters) &&
      matchesTipoExpedicion(row, filters) &&
      matchesEstadoConciliacion(row, filters),
  );
};
