import regularFontUrl from "@/assets/fonts/LiberationSans-Regular.ttf?url";
import boldFontUrl from "@/assets/fonts/LiberationSans-Bold.ttf?url";
import { formatBR, todayISO } from "@/lib/dates";
import { addPdfPageNumbers, excelDateCell, saveFilteredReportSheets } from "@/lib/reportFiles";
import { ATTENDANCE_OPTIONS, CONVOCATION_OPTIONS, summarizeConvocations } from "@/lib/trainingConvocations";
import { TRAINING_MODALITIES, TRAINING_STATUSES, TRAINING_TYPES, TRAINING_URGENCIES } from "@/lib/trainingRequests";

const REPORT_TITLE = "Solicitações de Treinamento";
const HISTORY_TITLE = "Histórico de convocações";
const PDF_FONT = "LiberationSans";
const NAVY = "#24456F";
const MUTED = "#52657B";
const STRIPE = "#F3F6FA";
const NOT_INVITED = "Não convocado";
const ATTENDANCE_COLORS = {
  waiting: { textColor: "#825700", backgroundColor: "#FFF3D7" },
  attended: { textColor: "#20614B", backgroundColor: "#E9F5EE" },
  absent: { textColor: "#983944", backgroundColor: "#FBEDEF" },
};

const labelFor = (options, value) => options.find((item) => item.value === value)?.label || "";
const attemptLabel = (count) => labelFor(CONVOCATION_OPTIONS, String(count));
const certificateLabel = (value) => value == null ? "Não informado" : value ? "Sim" : "Não";

function reportDescription(requests, filters) {
  const count = requests.length;
  return [
    formatBR(todayISO()),
    `${count} ${count === 1 ? "solicitação" : "solicitações"}`,
    ...(filters.length ? filters : ["Sem filtros"]),
  ].join(" · ");
}

function reportRows(requests) {
  return requests.map((request) => {
    const attempts = request.convocations ?? [];
    const { trainingDate } = summarizeConvocations(request);
    return {
      request, attempts, trainingDate,
      latest: attempts.at(-1),
      status: request.transferred_to_request_id ? "Transferida" : labelFor(TRAINING_STATUSES, request.status),
      urgency: labelFor(TRAINING_URGENCIES, request.urgency),
      certificate: certificateLabel(request.certificate_issued),
    };
  });
}

function attendanceCell(value) {
  return value ? {
    value: labelFor(ATTENDANCE_OPTIONS, value),
    fontWeight: "bold",
    ...ATTENDANCE_COLORS[value],
  } : null;
}

function reportSheet(sheet, title, description, headers, widths, rows, overview = []) {
  return {
    sheet,
    showGridLines: false,
    stickyRowsCount: overview.length ? 1 : 4,
    filterHeaderIndex: 3 + overview.length,
    columns: widths.map((width) => ({ width })),
    data: [
      [{ value: title, span: headers.length, fontSize: 16, fontWeight: "bold", textColor: "#FFFFFF", backgroundColor: NAVY, height: 32 }],
      [{ value: description, span: headers.length, textColor: MUTED, backgroundColor: STRIPE, height: 23, wrap: true }],
      ...overview,
      [{ value: "", height: 10 }],
      headers.map((value) => ({
        value, fontWeight: "bold", backgroundColor: NAVY, textColor: "#FFFFFF", wrap: true, height: 30,
      })),
      ...rows.map((row, index) => row.map((cell) => ({
        backgroundColor: index % 2 ? STRIPE : "#FFFFFF",
        alignVertical: "center",
        wrap: true,
        ...(cell && typeof cell === "object" ? cell : { value: cell ?? "" }),
      }))),
    ],
  };
}

function convocationHistorySheet(requests) {
  const rows = reportRows(requests).flatMap(({ request, attempts }) => attempts.map((attempt, index) => [
    request.employee_name, request.registration, request.training_title, attemptLabel(index + 1),
    excelDateCell(attempt.invited_on), excelDateCell(attempt.training_on),
    attendanceCell(attempt.attendance), attempt.note,
  ]));
  return reportSheet(HISTORY_TITLE, HISTORY_TITLE,
    `${rows.length} ${rows.length === 1 ? "tentativa registrada" : "tentativas registradas"}`, [
      "Colaborador", "Matrícula", "Treinamento", "Convocação", "Data da convocação",
      "Data do treinamento", "Comparecimento", "Observação da falta",
    ], [22, 12, 31, 19, 20, 21, 19, 35], rows);
}

function pdfConvocation({ latest, attempts, trainingDate }) {
  if (!latest) {
    return [NOT_INVITED, ...(trainingDate ? [`Treinamento previsto em ${formatBR(trainingDate)}`] : [])];
  }
  return [
    `${attemptLabel(attempts.length)} · ${labelFor(ATTENDANCE_OPTIONS, latest.attendance)}`,
    `Convocado em ${formatBR(latest.invited_on)}`,
    `Treinamento em ${formatBR(trainingDate)}`,
  ];
}

async function readFont(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Não foi possível carregar a fonte do relatório.");
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function createTrainingPdf() {
  const [{ jsPDF }, { autoTable }, regular, bold] = await Promise.all([
    import("jspdf"), import("jspdf-autotable"), readFont(regularFontUrl), readFont(boldFontUrl),
  ]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", putOnlyUsedFonts: true, compress: true });
  for (const [style, data] of [["normal", regular], ["bold", bold]]) {
    const name = `${PDF_FONT}-${style}.ttf`;
    doc.addFileToVFS(name, data);
    doc.addFont(name, PDF_FONT, style);
  }
  return { doc, autoTable };
}

const sessionReportName = (extension, individual) => `${individual ? "turma" : "treinamentos"}-${todayISO()}.${extension}`;
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const hours = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const money = (value) => value == null ? "" : currency.format(value);
const moneyCell = (value) => value == null ? null : { value: Number(value), format: '"R$" #,##0.00' };

function sessionStatistics({ requests, totalsRequests = requests, costs }) {
  return {
    active: costs?.participant_count ?? totalsRequests.filter((item) => !item.transferred_to_request_id).length,
    invited: costs?.invited_count ?? totalsRequests.filter((item) => item.convocations?.length).length,
    attended: costs?.attended_count ?? totalsRequests.filter((item) => summarizeConvocations(item).attendance === "attended").length,
    absent: totalsRequests.filter((item) => summarizeConvocations(item).attendance === "absent").length,
  };
}

function sessionDetails(group, workbook = false) {
  const { session, costs } = group;
  const stats = sessionStatistics(group);
  const date = workbook ? excelDateCell : formatBR;
  const amount = workbook ? moneyCell : money;
  return [
    { title: "Agendamento e operação", fields: [
      ["Data do Agendamento", date(session.planned_on)],
      ["Horário", session.start_time?.slice(0, 5)],
      ["Carga Horária", session.duration_hours == null ? null : `${hours.format(session.duration_hours)} h`],
      ["Tipo", labelFor(TRAINING_TYPES, session.training_type)],
      ["Modalidade", labelFor(TRAINING_MODALITIES, session.modality)],
      ["Local", session.location],
      ["Facilitador", session.facilitator],
    ] },
    { title: "Participação e custos", fields: [
      ["Inscritos ativos", stats.active],
      ["Convocados", stats.invited],
      ["Compareceram", stats.attended],
      ["Não compareceram", stats.absent],
      ["Custo total", amount(session.total_cost)],
      ["Custo por colaborador", amount(costs?.cost_per_employee)],
    ] },
    { title: "Solicitação e registros", fields: [
      ["Solicitante", session.requester],
      ["Data da solicitação", date(session.requested_on)],
      ["Fornecedor", session.provider],
      ["Criticidade", { baixa: "Baixa", media: "Média", alta: "Alta" }[session.criticality]],
      ["Lançado no sistema", certificateLabel(session.posted_in_system)],
      ["Lançado na planilha oficial", certificateLabel(session.posted_in_official_sheet)],
    ] },
  ];
}

const ENROLLMENT_HEADERS = [
  "Colaborador", "Matrícula", "Função", "Departamento / Área", "Solicitante", "Gestor imediato",
  "Data da solicitação", "Status", "Urgência", "Convocação", "Data da convocação",
  "Data do treinamento", "Comparecimento", "Certificado",
];

function workbookEnrollmentRows(group) {
  return reportRows(group.requests).map(({ request, attempts, latest, status, urgency, certificate }) => [
    request.employee_name, request.registration, request.employee_role, request.department,
    request.requester, request.immediate_manager, excelDateCell(request.requested_date),
    status, urgency, latest ? attemptLabel(attempts.length) : NOT_INVITED,
    excelDateCell(latest?.invited_on), excelDateCell(latest?.training_on || group.session.planned_on || request.training_date),
    attendanceCell(latest?.attendance) ?? NOT_INVITED, certificate,
  ]);
}

export async function exportTrainingSessionsExcel(groups, { filters } = {}) {
  const sheets = groups.map((group, index) => {
    const { session } = group;
    const title = `${index + 1} - ${session.training_title.replace(/[\\/:?*[\]]/g, " ")}`.slice(0, 31).trim().replace(/'+$/, "");
    const blocks = sessionDetails(group, true);
    const overview = [
      blocks.flatMap(({ title: label }) => [{ value: label, fontWeight: "bold", span: 4, height: 22,
        backgroundColor: "#DEE8F5", textColor: NAVY }, null, null, null]),
      ...Array.from({ length: Math.max(...blocks.map(({ fields }) => fields.length)) }, (_, row) =>
        blocks.flatMap(({ fields }) => {
          const [label, value] = fields[row] ?? ["", ""];
          return [
            { value: label, fontWeight: "bold", span: 2, backgroundColor: STRIPE, textColor: MUTED }, null,
            { span: 2, wrap: true, ...(value && typeof value === "object" ? value : { value: value ?? "" }) }, null,
          ];
        })),
    ];
    if (session.posting_notes) overview.push([
      { value: "Observações", fontWeight: "bold", span: 2, backgroundColor: STRIPE }, null,
      { value: session.posting_notes, span: 10, wrap: true,
        height: Math.min(300, 16 * Math.max(2, Math.ceil(session.posting_notes.length / 160) + session.posting_notes.split("\n").length - 1)) },
    ]);
    const description = filters ? `${group.stage} · ${reportDescription(group.requests, filters)}` : group.stage;
    return reportSheet(title, session.training_title, description, ENROLLMENT_HEADERS,
      [29, 12, 25, 25, 24, 24, 16, 22, 15, 20, 20, 20, 20, 16],
      workbookEnrollmentRows(group), overview);
  });
  if (filters) {
    await saveFilteredReportSheets(sessionReportName("xlsx", true), [
      ...sheets, convocationHistorySheet(groups[0].requests),
    ]);
    return;
  }
  const summary = groups.map((group, index) => {
    const { session, stage, costs } = group;
    const stats = sessionStatistics(group);
    return [
      sheets[index].sheet, session.training_title, stage, excelDateCell(session.requested_on),
      excelDateCell(session.planned_on), session.start_time?.slice(0, 5), session.provider,
      stats.active, stats.invited, stats.attended, stats.absent,
      moneyCell(session.total_cost), moneyCell(costs?.cost_per_employee),
    ];
  });
  await saveFilteredReportSheets(sessionReportName("xlsx"), [
    reportSheet("Resumo", "Treinamentos", `${formatBR(todayISO())} · ${groups.length} turmas`, [
      "Aba da turma", "Treinamento", "Etapa", "Solicitação", "Agendamento", "Horário", "Fornecedor",
      "Inscritos ativos", "Convocados", "Compareceram", "Não compareceram", "Custo total", "Custo por colaborador",
    ], [33, 34, 16, 15, 15, 11, 22, 14, 14, 15, 19, 17, 21], summary),
    ...sheets,
  ]);
}

export async function exportTrainingSessionsPdf(groups, { filters } = {}) {
  const { doc, autoTable } = await createTrainingPdf();
  const margin = 36;
  const width = doc.internal.pageSize.getWidth() - 2 * margin;
  doc.setProperties({ title: "Treinamentos" });

  groups.forEach((group, index) => {
    if (index) doc.addPage();
    doc.setFont(PDF_FONT, "bold");
    doc.setFontSize(16);
    const title = doc.splitTextToSize(group.session.training_title, width - 20);
    const top = 57 + title.length * 17;
    let headerPage = 0;
    function drawHeader() {
      const page = doc.getCurrentPageInfo().pageNumber;
      if (page === headerPage) return;
      headerPage = page;
      doc.setFillColor(NAVY);
      doc.roundedRect(margin, 18, width, top - 24, 5, 5, "F");
      doc.setFont(PDF_FONT, "bold");
      doc.setFontSize(16);
      doc.setTextColor("#FFFFFF");
      doc.text(title, margin + 10, 36);
      doc.setFont(PDF_FONT, "normal");
      doc.setFontSize(8);
      doc.setTextColor("#DCE9F7");
      doc.text(filters ? group.stage : `${group.stage} · Turma ${index + 1} de ${groups.length}`, margin + 10, top - 13);
    }

    const options = {
      margin: { left: margin, right: margin, top, bottom: 52 },
      styles: { font: PDF_FONT, fontSize: 9, overflow: "linebreak" },
      headStyles: { fillColor: NAVY },
      willDrawPage: drawHeader,
    };

    const blocks = sessionDetails(group);
    autoTable(doc, {
      ...options,
      startY: top,
      head: [blocks.map(({ title: label }) => label)],
      body: Array.from({ length: Math.max(...blocks.map(({ fields }) => fields.length)) }, (_, row) =>
        blocks.map(({ fields }) => {
          const [label, value] = fields[row] ?? [];
          return label ? `${label}: ${value === "" ? "—" : value ?? "—"}` : "";
        })),
      styles: { ...options.styles, fontSize: 8, cellPadding: { top: 1.6, right: 5, bottom: 1.6, left: 5 } },
      headStyles: { fillColor: "#DEE8F5", textColor: NAVY },
      columnStyles: Object.fromEntries(blocks.map((_, index) => [index, { cellWidth: width / blocks.length }])),
      theme: "striped",
    });

    const rows = reportRows(group.requests).map((record) => {
      const { request, latest, status, urgency, certificate } = record;
      return [
        [request.employee_name, request.registration && `Matrícula: ${request.registration}`, request.employee_role].filter(Boolean).join("\n"),
        request.department,
        [request.requester && `Solicitante: ${request.requester}`, request.immediate_manager && `Gestor: ${request.immediate_manager}`,
          request.requested_date && formatBR(request.requested_date)].filter(Boolean).join("\n"),
        [status, urgency].filter(Boolean).join("\n"),
        latest ? pdfConvocation(record).join("\n") : NOT_INVITED,
        certificate,
      ].map((value) => value || "—");
    });
    autoTable(doc, {
      ...options,
      startY: doc.lastAutoTable.finalY + 12,
      head: [["Colaborador", "Departamento / Área", "Solicitante e gestor", "Status e urgência", "Convocação e comparecimento", "Certificado"]],
      body: rows.length ? rows : [[{ content: "Nenhum inscrito nesta turma.", colSpan: 6 }]],
      rowPageBreak: "avoid",
      alternateRowStyles: { fillColor: STRIPE },
      didParseCell({ section, column, row, cell }) {
        if (section !== "body" || column.index !== 4 || !group.requests.length) return;
        const attendance = summarizeConvocations(group.requests[row.index]).attendance;
        const style = ATTENDANCE_COLORS[attendance];
        if (style) {
          cell.styles.textColor = style.textColor;
          cell.styles.fillColor = style.backgroundColor;
        }
      },
    });

    const notes = [
      group.session.posting_notes && ["Observações", group.session.posting_notes],
      filters?.length && ["Filtros da lista", filters.join(" · ")],
    ].filter(Boolean);
    if (notes.length) {
      autoTable(doc, {
        ...options,
        startY: doc.lastAutoTable.finalY + 10,
        body: notes,
        columnStyles: { 0: { cellWidth: 93, fontStyle: "bold", textColor: NAVY } },
        theme: "striped",
      });
    }
  });
  addPdfPageNumbers(doc, { margin, bottom: 24, label: "Agenda RH · Treinamentos", font: PDF_FONT });
  doc.save(sessionReportName("pdf", !!filters));
}
