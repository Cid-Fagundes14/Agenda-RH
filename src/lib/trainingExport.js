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
const reportName = (extension) => `solicitacoes-treinamento-${todayISO()}.${extension}`;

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
      [{ value: title, fontSize: 16, fontWeight: "bold", textColor: NAVY, height: 31 }],
      [{ value: description, textColor: MUTED, height: 22 }],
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

export async function exportTrainingExcel(requests, filters = []) {
  const records = reportRows(requests);
  const summary = records.map(({ request, attempts, latest, trainingDate, status, urgency, certificate }) => [
    request.employee_name, request.registration, request.employee_role, request.department,
    request.requester, request.immediate_manager, request.training_title,
    status, urgency,
    latest ? attemptLabel(attempts.length) : NOT_INVITED,
    excelDateCell(latest?.invited_on), excelDateCell(trainingDate), attendanceCell(latest?.attendance),
    certificate,
  ]);
  const history = records.flatMap(({ request, attempts }) => attempts.map((attempt, index) => [
    request.employee_name, request.registration, request.training_title, attemptLabel(index + 1),
    excelDateCell(attempt.invited_on), excelDateCell(attempt.training_on),
    attendanceCell(attempt.attendance), attempt.note,
  ]));

  await saveFilteredReportSheets(reportName("xlsx"), [
    reportSheet("Solicitações", REPORT_TITLE, reportDescription(requests, filters), [
      "Colaborador", "Matrícula", "Função", "Departamento / Área", "Solicitante", "Gestor imediato",
      "Treinamento", "Status da solicitação", "Urgência", "Última convocação",
      "Data da convocação", "Data do treinamento", "Comparecimento", "Certificado",
    ], [22, 12, 24, 21, 25, 25, 31, 22, 11, 20, 20, 21, 19, 16], summary),
    reportSheet(HISTORY_TITLE, HISTORY_TITLE,
      `${history.length} ${history.length === 1 ? "tentativa registrada" : "tentativas registradas"}`, [
        "Colaborador", "Matrícula", "Treinamento", "Convocação", "Data da convocação",
        "Data do treinamento", "Comparecimento", "Observação da falta",
      ], [22, 12, 31, 19, 20, 21, 19, 35], history),
  ]);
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

export async function exportTrainingPdf(requests, filters = []) {
  const { doc, autoTable } = await createTrainingPdf();
  const records = reportRows(requests);
  const width = doc.internal.pageSize.getWidth();
  const margin = 43;
  doc.setProperties({ title: REPORT_TITLE });
  doc.setFont(PDF_FONT, "bold");
  doc.setTextColor(NAVY);
  doc.setFontSize(23);
  doc.text(REPORT_TITLE, margin, 61);
  doc.setFont(PDF_FONT, "normal");
  doc.setTextColor(MUTED);
  doc.setFontSize(10);
  const details = doc.splitTextToSize(reportDescription(requests, filters), width - margin * 2);
  doc.text(details, margin, 82);
  const columnWidths = [116, 118, 75, 94, 78, 54, 163, 56];
  autoTable(doc, {
    startY: 103 + (details.length - 1) * 12,
    margin: { left: margin, right: margin, top: 38, bottom: 68 },
    head: [[
      "Colaborador", "Solicitante e gestor", "Departamento / Área", "Treinamento", "Status da solicitação",
      "Urgência", "Convocação e comparecimento", "Certificado",
    ]],
    body: records.map((record) => {
      const { request, status, urgency, certificate } = record;
      const employee = [
        request.employee_name,
        request.registration && `Matrícula: ${request.registration}`,
        request.employee_role && `Função: ${request.employee_role}`,
      ].filter(Boolean).join("\n");
      const contacts = [
        request.requester && `Solicitante: ${request.requester}`,
        request.immediate_manager && `Gestor imediato: ${request.immediate_manager}`,
      ].filter(Boolean).join("\n");
      return [
        employee, contacts, request.department, request.training_title,
        status, urgency, pdfConvocation(record), certificate,
      ].map((value) => value || "-");
    }),
    styles: {
      font: PDF_FONT, fontSize: 9, textColor: "#14283E",
      cellPadding: { top: 11, bottom: 11, left: 6, right: 6 }, overflow: "linebreak",
    },
    headStyles: { fillColor: NAVY, textColor: "#FFFFFF", fontSize: 8.3 },
    didParseCell({ section, row, cell }) {
      if (section === "body") cell.styles.fillColor = row.index % 2 ? STRIPE : "#FFFFFF";
    },
    columnStyles: Object.fromEntries(columnWidths.map((cellWidth, index) => [index, {
      cellWidth,
      ...(index === 0 ? { fontStyle: "bold" } : {}),
      ...(index === 6 ? { fontSize: 8.7, textColor: MUTED } : {}),
    }])),
    theme: "striped",
    rowPageBreak: "avoid",
    willDrawCell({ section, column, cell }) {
      if (section === "body" && column.index === 6) {
        // Keep the first line for custom coloring after the table draws the cell background.
        cell.text = [];
      }
    },
    didDrawCell({ section, column, row, cell }) {
      if (section !== "body") return;
      doc.setDrawColor("#D8E1EC");
      doc.setLineWidth(0.5);
      doc.line(cell.x, cell.y + cell.height, cell.x + cell.width, cell.y + cell.height);
      if (column.index !== 7) return;
      const record = records[row.index];
      const [heading, ...dates] = pdfConvocation(record);
      const [attempt, attendance] = heading.split(" · ");
      const x = cell.x + cell.padding("left");
      const y = cell.y + cell.padding("top") + 8;
      doc.setFontSize(8.7);
      doc.setFont(PDF_FONT, "bold");
      doc.setTextColor("#14283E");
      doc.text(attempt, x, y);
      const headingWidth = doc.getTextWidth(attempt);
      doc.setFont(PDF_FONT, "normal");
      if (attendance) {
        doc.setTextColor(ATTENDANCE_COLORS[record.latest.attendance]?.textColor ?? MUTED);
        doc.text(` · ${attendance}`, x + headingWidth, y);
      }
      doc.setTextColor(MUTED);
      dates.forEach((date, index) => doc.text(date, x, y + (index + 1) * 12));
    },
  });
  const note = "O relatório exibe a última convocação de cada solicitação. O histórico completo fica na planilha.";
  const noteY = doc.lastAutoTable.finalY + 18;
  doc.setFont(PDF_FONT, "normal");
  doc.setFontSize(9);
  doc.setTextColor(MUTED);
  doc.text(note, margin, noteY);
  addPdfPageNumbers(doc, { margin: 37, bottom: 29, label: "Agenda RH", font: PDF_FONT });
  doc.save(reportName("pdf"));
}

const sessionReportName = (extension) => `treinamentos-${todayISO()}.${extension}`;
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const hours = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const money = (value) => value == null ? "" : currency.format(value);
const moneyCell = (value) => value == null ? null : { value: Number(value), format: '"R$" #,##0.00' };

function sessionStatistics({ requests, costs }) {
  return {
    active: costs?.participant_count ?? requests.filter((item) => !item.transferred_to_request_id).length,
    invited: costs?.invited_count ?? requests.filter((item) => item.convocations?.length).length,
    attended: costs?.attended_count ?? requests.filter((item) => summarizeConvocations(item).attendance === "attended").length,
    absent: requests.filter((item) => summarizeConvocations(item).attendance === "absent").length,
  };
}

function sessionDetails(group, workbook = false) {
  const { session, stage, costs } = group;
  const stats = sessionStatistics(group);
  const date = workbook ? excelDateCell : formatBR;
  const amount = workbook ? moneyCell : money;
  return [
    ["Etapa", stage],
    ["Criticidade", { baixa: "Baixa", media: "Média", alta: "Alta" }[session.criticality]],
    ["Solicitante", session.requester],
    ["Data da solicitação", date(session.requested_on)],
    ["Data do Agendamento", date(session.planned_on)],
    ["Horário", session.start_time?.slice(0, 5)],
    ["Tipo de treinamento", labelFor(TRAINING_TYPES, session.training_type)],
    ["Modalidade", labelFor(TRAINING_MODALITIES, session.modality)],
    ["Local", session.location],
    ["Facilitador", session.facilitator],
    ["Fornecedor", session.provider],
    ["Carga Horária", session.duration_hours == null ? null : `${hours.format(session.duration_hours)} h`],
    ["Inscritos ativos", stats.active],
    ["Convocados", stats.invited],
    ["Compareceram", stats.attended],
    ["Não compareceram", stats.absent],
    ["Custo total", amount(session.total_cost)],
    ["Custo por colaborador", amount(costs?.cost_per_employee)],
    ["Lançado no sistema", certificateLabel(session.posted_in_system)],
    ["Lançado na planilha oficial", certificateLabel(session.posted_in_official_sheet)],
    ["Observações", session.posting_notes],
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

export async function exportTrainingSessionsExcel(groups) {
  const sheets = groups.map((group, index) => {
    const { session } = group;
    const title = `${index + 1} - ${session.training_title.replace(/[\\/:?*[\]]/g, " ")}`.slice(0, 31).trim().replace(/'+$/, "");
    const overview = sessionDetails(group, true).map(([label, value]) => {
      const isNotes = label === "Observações";
      return [
        { value: label, fontWeight: "bold" },
        typeof value === "object" && value !== null ? value : {
          value: value ?? "", wrap: isNotes, ...(isNotes ? { span: 6 } : {}),
        },
      ];
    });
    return reportSheet(title, session.training_title, group.stage, ENROLLMENT_HEADERS,
      [29, 12, 25, 25, 24, 24, 16, 22, 15, 20, 20, 20, 20, 16],
      workbookEnrollmentRows(group), overview);
  });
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

export async function exportTrainingSessionsPdf(groups) {
  const { doc, autoTable } = await createTrainingPdf();
  const margin = 36;
  const width = doc.internal.pageSize.getWidth() - 2 * margin;
  doc.setProperties({ title: "Treinamentos" });

  groups.forEach((group, index) => {
    if (index) doc.addPage();
    doc.setFont(PDF_FONT, "bold");
    doc.setFontSize(16);
    const title = doc.splitTextToSize(group.session.training_title, width);
    const top = 52 + title.length * 18;
    let headerPage = 0;
    function drawHeader() {
      const page = doc.getCurrentPageInfo().pageNumber;
      if (page === headerPage) return;
      headerPage = page;
      doc.setFont(PDF_FONT, "bold");
      doc.setFontSize(16);
      doc.setTextColor(NAVY);
      doc.text(title, margin, 34);
      doc.setFont(PDF_FONT, "normal");
      doc.setFontSize(9);
      doc.setTextColor(MUTED);
      doc.text(`${group.stage} · Turma ${index + 1} de ${groups.length}`, margin, top - 14);
    }

    const options = {
      margin: { left: margin, right: margin, top, bottom: 52 },
      styles: { font: PDF_FONT, fontSize: 9, overflow: "linebreak" },
      headStyles: { fillColor: NAVY },
      willDrawPage: drawHeader,
    };
    const details = sessionDetails(group);
    const overview = [];
    for (let offset = 0; offset < details.length - 1; offset += 2) {
      overview.push([...details[offset], ...details[offset + 1]].map((value) => value ?? "—"));
    }
    const [notesLabel, notes] = details.at(-1);
    if (notes) overview.push([notesLabel, { content: notes, colSpan: 3 }]);

    autoTable(doc, {
      ...options,
      startY: top,
      head: [[{ content: "Resumo da turma", colSpan: 4 }]],
      body: overview,
      columnStyles: { 0: { cellWidth: 116, fontStyle: "bold" }, 2: { cellWidth: 116, fontStyle: "bold" } },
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
    });
  });
  addPdfPageNumbers(doc, { margin, bottom: 24, label: "Agenda RH · Treinamentos", font: PDF_FONT });
  doc.save(sessionReportName("pdf"));
}
