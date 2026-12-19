/**
 * Independent client-side PDF generator for AI Resume Analyzer interview reports.
 * Uses only the existing report data already loaded in the dashboard (no AI or API calls).
 */

const COLORS = {
  darkBg: [5, 7, 13], // #05070d
  darkCard: [12, 16, 24], // #0c1018
  darkBorder: [35, 41, 56], // #232938
  codeBg: [15, 23, 42], // #0f172a
  codeText: [226, 232, 240], // #e2e8f0
  pink: [236, 21, 96], // #ec1560
  purple: [155, 63, 242], // #9b3ff2
  textDark: [17, 24, 39], // #111827
  textBody: [55, 65, 81], // #374151
  textMuted: [107, 114, 128], // #6b7280
  textLight: [245, 246, 250], // #f5f6fa
  textLightMuted: [154, 161, 177], // #9aa1b1
  cardLight: [248, 249, 252], // #f8f9fc
  cardBorder: [226, 230, 238], // #e2e6ee
  white: [255, 255, 255],
  high: [225, 29, 72], // #e11d48
  highBg: [255, 241, 242],
  medium: [217, 119, 6], // #d97706
  mediumBg: [255, 251, 235],
  low: [22, 163, 74], // #16a34a
  lowBg: [240, 253, 244],
};

const PAGE = {
  width: 210, // A4 mm
  height: 297,
  marginX: 16,
  marginTop: 22,
  marginBottom: 18,
};
const CONTENT_WIDTH = PAGE.width - PAGE.marginX * 2;
const CONTENT_BOTTOM = PAGE.height - PAGE.marginBottom;

function sanitizeText(value) {
  if (value == null) return "";
  return String(value)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u2022\u25CF\u25AA\u25B8]/g, "-")
    .replace(/[\u2192\u2794]/g, "->")
    .replace(/[\u2190]/g, "<-")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x09\x0A\x20-\x7E\xA1-\xFF]/g, "")
    .trim();
}

function getMatchAssessment(score) {
  const numeric = Number(score);
  if (!Number.isFinite(numeric)) {
    return { label: "Not Available", color: COLORS.textMuted, bg: COLORS.cardLight };
  }
  if (numeric >= 80) {
    return { label: "Strong Match", color: COLORS.low, bg: COLORS.lowBg };
  }
  if (numeric >= 60) {
    return { label: "Moderate Match", color: COLORS.medium, bg: COLORS.mediumBg };
  }
  return { label: "Needs Improvement", color: COLORS.high, bg: COLORS.highBg };
}

function getSeverityStyle(severity) {
  const key = String(severity || "").toLowerCase();
  if (key === "high") return { label: "HIGH", color: COLORS.high, bg: COLORS.highBg };
  if (key === "medium") return { label: "MEDIUM", color: COLORS.medium, bg: COLORS.mediumBg };
  return { label: "LOW", color: COLORS.low, bg: COLORS.lowBg };
}

/**
 * Splits an answer string into ordered text and fenced code blocks,
 * preserving the exact AI-generated content without truncating or inventing anything.
 */
function parseAnswerBlocks(rawAnswer) {
  const text = sanitizeText(rawAnswer);
  if (!text) return [];

  const blocks = [];
  const fenceRegex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = fenceRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const before = text.slice(lastIndex, match.index).trim();
      if (before) blocks.push({ type: "text", content: before });
    }
    blocks.push({
      type: "code",
      language: (match[1] || "").trim(),
      content: match[2].replace(/^\n+|\n+$/g, ""),
    });
    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    const rest = text.slice(lastIndex).trim();
    if (rest) blocks.push({ type: "text", content: rest });
  }

  return blocks;
}

function formatDate(dateValue) {
  const d = dateValue ? new Date(dateValue) : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function setColor(doc, rgb, mode = "text") {
  if (mode === "fill") doc.setFillColor(rgb[0], rgb[1], rgb[2]);
  else if (mode === "draw") doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  else doc.setTextColor(rgb[0], rgb[1], rgb[2]);
}

function drawAccentBar(doc, x, y, width, height) {
  const steps = 24;
  const stepWidth = width / steps;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const r = Math.round(COLORS.pink[0] + (COLORS.purple[0] - COLORS.pink[0]) * t);
    const g = Math.round(COLORS.pink[1] + (COLORS.purple[1] - COLORS.pink[1]) * t);
    const b = Math.round(COLORS.pink[2] + (COLORS.purple[2] - COLORS.pink[2]) * t);
    doc.setFillColor(r, g, b);
    doc.rect(x + i * stepWidth, y, stepWidth + 0.15, height, "F");
  }
}

export async function generateInterviewReportPdf(report, user = null) {
  if (!report || typeof report !== "object") {
    throw new Error("Interview report data is not available yet.");
  }

  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const jobRole = sanitizeText(report.title) || "Target Position";
  const candidateName = sanitizeText(user?.username) || "Candidate";
  const candidateEmail = sanitizeText(user?.email);
  const matchScore = Number.isFinite(Number(report.matchScore))
    ? Math.round(Number(report.matchScore))
    : null;
  const assessment = getMatchAssessment(matchScore);
  const techQuestions = Array.isArray(report.technicalQuestions)
    ? report.technicalQuestions
    : [];
  const behavioralQuestions = Array.isArray(report.behavioralQuestions)
    ? report.behavioralQuestions
    : [];
  const skillGaps = Array.isArray(report.skillGaps) ? report.skillGaps : [];
  const roadmap = Array.isArray(report.preparationPlan)
    ? report.preparationPlan
    : [];
  const reportDate = formatDate(report.createdAt);

  let y = PAGE.marginTop;

  const ensureSpace = (neededHeight) => {
    if (y + neededHeight > CONTENT_BOTTOM) {
      doc.addPage();
      y = PAGE.marginTop;
      return true;
    }
    return false;
  };

  const drawSectionHeading = (sectionNumber, title, subtitle) => {
    drawAccentBar(doc, PAGE.marginX, y, 22, 1.5);
    y += 5;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    setColor(doc, COLORS.pink);
    doc.text(`SECTION ${sectionNumber}`, PAGE.marginX, y);
    y += 6.5;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    setColor(doc, COLORS.textDark);
    const titleLines = doc.splitTextToSize(sanitizeText(title), CONTENT_WIDTH);
    doc.text(titleLines, PAGE.marginX, y);
    y += titleLines.length * 7 + 1;

    if (subtitle) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      setColor(doc, COLORS.textMuted);
      const subLines = doc.splitTextToSize(sanitizeText(subtitle), CONTENT_WIDTH);
      doc.text(subLines, PAGE.marginX, y);
      y += subLines.length * 4.6 + 1;
    }

    setColor(doc, COLORS.cardBorder, "draw");
    doc.setLineWidth(0.35);
    doc.line(PAGE.marginX, y + 1, PAGE.marginX + CONTENT_WIDTH, y + 1);
    y += 7;
  };

  const renderCodeBlock = (content, language, x, width) => {
    const padX = 3.5;
    const padY = 3.2;
    const lineH = 4.0;
    const innerWidth = width - padX * 2;

    doc.setFont("courier", "normal");
    doc.setFontSize(8.2);

    const rawLines = content.split("\n");
    const wrappedLines = [];
    for (const rl of rawLines) {
      if (!rl.length) {
        wrappedLines.push("");
      } else {
        const split = doc.splitTextToSize(rl, innerWidth);
        wrappedLines.push(...split);
      }
    }

    let lineIdx = 0;
    while (lineIdx < wrappedLines.length) {
      const hasHeader = lineIdx === 0 && Boolean(language);
      const headerH = hasHeader ? 4.5 : 0;
      const available = CONTENT_BOTTOM - y;
      const minChunkH = padY * 2 + headerH + lineH;

      if (available < minChunkH) {
        doc.addPage();
        y = PAGE.marginTop;
        continue;
      }

      const maxLinesHere = Math.max(
        1,
        Math.floor((available - padY * 2 - headerH) / lineH),
      );
      const slice = wrappedLines.slice(lineIdx, lineIdx + maxLinesHere);
      const boxH = padY * 2 + headerH + slice.length * lineH;

      setColor(doc, COLORS.codeBg, "fill");
      doc.roundedRect(x, y, width, boxH, 2, 2, "F");

      let textY = y + padY;
      if (hasHeader) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        setColor(doc, COLORS.textLightMuted);
        doc.text(language.toUpperCase(), x + padX, textY + 2.2);
        textY += headerH;
      }

      doc.setFont("courier", "normal");
      doc.setFontSize(8.2);
      setColor(doc, COLORS.codeText);
      for (const line of slice) {
        doc.text(line, x + padX, textY + 2.8);
        textY += lineH;
      }

      y += boxH + 2.5;
      lineIdx += slice.length;
    }
  };

  const renderTextBlock = (text, x, width, { highlightStar = false } = {}) => {
    const lineH = 4.6;
    const paragraphs = text.split("\n");

    for (const rawLine of paragraphs) {
      const line = rawLine.trim();
      if (!line) {
        y += 2;
        continue;
      }

      // Clean simple markdown bold wrappers without altering content
      const cleanLine = line.replace(/\*\*(.*?)\*\*/g, "$1");

      // Highlight STAR section labels when present in behavioral answers
      const starMatch = highlightStar
        ? cleanLine.match(/^(?:[-*]\s*)?(Situation|Task|Action|Result)\s*:\s*(.*)$/i)
        : null;

      if (starMatch) {
        const label = `${starMatch[1].charAt(0).toUpperCase()}${starMatch[1].slice(1).toLowerCase()}:`;
        const rest = starMatch[2];
        ensureSpace(lineH * 2);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        setColor(doc, COLORS.purple);
        doc.text(label, x, y + 3.2);
        const labelWidth = doc.getTextWidth(label) + 2;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9.4);
        setColor(doc, COLORS.textBody);
        const firstLineWrapped = doc.splitTextToSize(rest, Math.max(20, width - labelWidth));
        if (firstLineWrapped.length > 0) {
          doc.text(firstLineWrapped[0], x + labelWidth, y + 3.2);
          y += lineH;
          if (firstLineWrapped.length > 1) {
            const remainder = firstLineWrapped.slice(1).join(" ");
            const restWrapped = doc.splitTextToSize(remainder, width);
            for (const rl of restWrapped) {
              ensureSpace(lineH);
              doc.text(rl, x, y + 3.2);
              y += lineH;
            }
          }
        } else {
          y += lineH;
        }
        y += 0.8;
        continue;
      }

      // Check bullet line
      const bulletMatch = cleanLine.match(/^[-*]\s+(.*)$/);
      if (bulletMatch) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9.4);
        setColor(doc, COLORS.textBody);
        const wrapped = doc.splitTextToSize(bulletMatch[1], width - 5);
        for (let i = 0; i < wrapped.length; i++) {
          ensureSpace(lineH);
          if (i === 0) {
            setColor(doc, COLORS.pink, "fill");
            doc.circle(x + 1.4, y + 2.1, 0.7, "F");
            setColor(doc, COLORS.textBody);
          }
          doc.text(wrapped[i], x + 4.5, y + 3.2);
          y += lineH;
        }
        continue;
      }

      // Check sub-heading style line (e.g., "Key Concepts:" / "Important Concepts:")
      const headingMatch = cleanLine.match(/^(#{1,4})\s+(.*)$/);
      if (headingMatch) {
        ensureSpace(lineH + 2);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        setColor(doc, COLORS.textDark);
        const wrapped = doc.splitTextToSize(headingMatch[2], width);
        for (const wl of wrapped) {
          ensureSpace(lineH);
          doc.text(wl, x, y + 3.4);
          y += lineH + 0.4;
        }
        continue;
      }

      // Regular paragraph
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.4);
      setColor(doc, COLORS.textBody);
      const wrapped = doc.splitTextToSize(cleanLine, width);
      for (const wl of wrapped) {
        ensureSpace(lineH);
        doc.text(wl, x, y + 3.2);
        y += lineH;
      }
    }
  };

  const renderQuestionSection = (
    questions,
    { isBehavioral = false } = {},
  ) => {
    if (!questions.length) {
      ensureSpace(14);
      setColor(doc, COLORS.cardLight, "fill");
      setColor(doc, COLORS.cardBorder, "draw");
      doc.roundedRect(PAGE.marginX, y, CONTENT_WIDTH, 14, 2, 2, "FD");
      doc.setFont("helvetica", "italic");
      doc.setFontSize(9.5);
      setColor(doc, COLORS.textMuted);
      doc.text(
        `No ${isBehavioral ? "behavioral" : "technical"} questions were found in this report.`,
        PAGE.marginX + 5,
        y + 8.5,
      );
      y += 18;
      return;
    }

    questions.forEach((item, index) => {
      const qNum = `Q${index + 1}`;
      const questionText = sanitizeText(item?.question) || "Question not provided";
      const intentionText = sanitizeText(item?.intention);
      const answerBlocks = parseAnswerBlocks(item?.answer);

      // Measure question header height to avoid orphaned headers
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      const qLines = doc.splitTextToSize(questionText, CONTENT_WIDTH - 20);
      const headerHeight = Math.max(12, qLines.length * 5.2 + 6);

      // Keep question header with at least a couple lines of content
      ensureSpace(headerHeight + 24);

      // Question header card
      setColor(doc, COLORS.cardLight, "fill");
      setColor(doc, COLORS.cardBorder, "draw");
      doc.setLineWidth(0.3);
      doc.roundedRect(PAGE.marginX, y, CONTENT_WIDTH, headerHeight, 2, 2, "FD");

      // Pink left accent stripe
      setColor(doc, isBehavioral ? COLORS.purple : COLORS.pink, "fill");
      doc.rect(PAGE.marginX, y, 1.5, headerHeight, "F");

      // Q number badge
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      setColor(doc, isBehavioral ? COLORS.purple : COLORS.pink);
      doc.text(qNum, PAGE.marginX + 5, y + 7.2);

      // Complete question text
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      setColor(doc, COLORS.textDark);
      doc.text(qLines, PAGE.marginX + 15, y + 7.2);

      y += headerHeight + 3.5;

      // Intention sub-section
      if (intentionText) {
        ensureSpace(11);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        setColor(doc, COLORS.purple);
        doc.text("INTERVIEWER INTENTION", PAGE.marginX + 2, y + 2.8);
        y += 4.5;
        renderTextBlock(intentionText, PAGE.marginX + 2, CONTENT_WIDTH - 4);
        y += 2;
      }

      // Answer sub-section (mandatory complete answer)
      ensureSpace(11);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      setColor(doc, COLORS.pink);
      doc.text(
        isBehavioral ? "MODEL ANSWER (STAR PRESERVED)" : "DETAILED ANSWER",
        PAGE.marginX + 2,
        y + 2.8,
      );
      y += 4.8;

      if (answerBlocks.length === 0) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(9.2);
        setColor(doc, COLORS.textMuted);
        doc.text("Answer not provided.", PAGE.marginX + 2, y + 3.2);
        y += 5;
      } else {
        for (const block of answerBlocks) {
          if (block.type === "code") {
            renderCodeBlock(
              block.content,
              block.language,
              PAGE.marginX + 2,
              CONTENT_WIDTH - 4,
            );
          } else {
            renderTextBlock(block.content, PAGE.marginX + 2, CONTENT_WIDTH - 4, {
              highlightStar: isBehavioral,
            });
          }
        }
      }

      // Spacing and subtle divider between questions
      y += 3;
      if (index < questions.length - 1) {
        ensureSpace(6);
        setColor(doc, COLORS.cardBorder, "draw");
        doc.setLineWidth(0.2);
        doc.line(PAGE.marginX, y, PAGE.marginX + CONTENT_WIDTH, y);
        y += 5;
      }
    });
  };

  // ══════════════════════════════════════════════════════════════
  // PAGE 1: COVER PAGE
  // ══════════════════════════════════════════════════════════════
  setColor(doc, COLORS.darkBg, "fill");
  doc.rect(0, 0, PAGE.width, PAGE.height, "F");

  // Top gradient accent bar
  drawAccentBar(doc, 0, 0, PAGE.width, 4);

  // Subtle decorative glow bar on left
  drawAccentBar(doc, 22, 62, 34, 1.8);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  setColor(doc, COLORS.pink);
  doc.text("AI RESUME ANALYZER", 22, 74);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(30);
  setColor(doc, COLORS.textLight);
  const coverTitleLines = doc.splitTextToSize(
    "Interview Preparation Report",
    PAGE.width - 44,
  );
  doc.text(coverTitleLines, 22, 92);

  let coverY = 92 + coverTitleLines.length * 12;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  setColor(doc, COLORS.textLightMuted);
  doc.text(
    "Personalized analysis, model answers, skill-gap assessment & roadmap",
    22,
    coverY + 2,
  );

  // Cover Metadata Card
  const cardX = 22;
  const cardY = 148;
  const cardW = PAGE.width - 44;
  const cardH = 82;

  setColor(doc, COLORS.darkCard, "fill");
  setColor(doc, COLORS.darkBorder, "draw");
  doc.setLineWidth(0.5);
  doc.roundedRect(cardX, cardY, cardW, cardH, 4, 4, "FD");
  drawAccentBar(doc, cardX, cardY, cardW, 1.4);

  const metaRows = [
    ["CANDIDATE", candidateName],
    ["TARGET ROLE", jobRole],
    [
      "ATS MATCH SCORE",
      matchScore !== null
        ? `${matchScore}%  (${assessment.label})`
        : "Not Available",
    ],
    ["GENERATED ON", reportDate],
  ];

  let my = cardY + 15;
  metaRows.forEach(([label, value], idx) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    setColor(doc, COLORS.textLightMuted);
    doc.text(label, cardX + 10, my);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    if (idx === 2 && matchScore !== null) {
      setColor(doc, assessment.color);
    } else {
      setColor(doc, COLORS.textLight);
    }
    const valLines = doc.splitTextToSize(value, cardW - 64);
    doc.text(valLines[0] || "", cardX + 52, my);

    if (idx < metaRows.length - 1) {
      setColor(doc, COLORS.darkBorder, "draw");
      doc.setLineWidth(0.25);
      doc.line(cardX + 10, my + 6.5, cardX + cardW - 10, my + 6.5);
    }
    my += 16.5;
  });

  // Cover stats strip
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  setColor(doc, COLORS.textLightMuted);
  doc.text(
    `${techQuestions.length} Technical Questions   |   ${behavioralQuestions.length} Behavioral Questions   |   ${skillGaps.length} Skill Gaps   |   ${roadmap.length}-Day Roadmap`,
    PAGE.width / 2,
    254,
    { align: "center" },
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  setColor(doc, COLORS.textLightMuted);
  doc.text(
    "AI Resume Analyzer - Interview Preparation Report",
    PAGE.width / 2,
    279,
    { align: "center" },
  );

  // ══════════════════════════════════════════════════════════════
  // PAGE 2: TABLE OF CONTENTS (page numbers filled after rendering)
  // ══════════════════════════════════════════════════════════════
  doc.addPage();
  const tocPageNumber = doc.internal.getNumberOfPages();

  // ══════════════════════════════════════════════════════════════
  // SECTION 1: INTERVIEW PREPARATION SUMMARY
  // ══════════════════════════════════════════════════════════════
  doc.addPage();
  y = PAGE.marginTop;
  const sec1Page = doc.internal.getNumberOfPages();

  drawSectionHeading(
    "1",
    "Interview Preparation Summary",
    "Executive snapshot of your resume match, question inventory, and identified skill gaps.",
  );

  // 4 metric tiles
  const gap = 3.5;
  const tileW = (CONTENT_WIDTH - gap * 3) / 4;
  const tileH = 26;
  const tiles = [
    {
      label: "ATS MATCH SCORE",
      value: matchScore !== null ? `${matchScore}%` : "N/A",
      sub: assessment.label,
      color: assessment.color,
      bg: assessment.bg,
    },
    {
      label: "TECHNICAL Q&A",
      value: String(techQuestions.length),
      sub: "Questions & answers",
      color: COLORS.pink,
      bg: COLORS.cardLight,
    },
    {
      label: "BEHAVIORAL Q&A",
      value: String(behavioralQuestions.length),
      sub: "Questions & answers",
      color: COLORS.purple,
      bg: COLORS.cardLight,
    },
    {
      label: "SKILL GAPS",
      value: String(skillGaps.length),
      sub: `${roadmap.length}-day roadmap`,
      color: COLORS.textDark,
      bg: COLORS.cardLight,
    },
  ];

  tiles.forEach((tile, idx) => {
    const tx = PAGE.marginX + idx * (tileW + gap);
    setColor(doc, tile.bg, "fill");
    setColor(doc, COLORS.cardBorder, "draw");
    doc.setLineWidth(0.3);
    doc.roundedRect(tx, y, tileW, tileH, 2.5, 2.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    setColor(doc, COLORS.textMuted);
    doc.text(tile.label, tx + 4, y + 6.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    setColor(doc, tile.color);
    doc.text(tile.value, tx + 4, y + 16);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    setColor(doc, COLORS.textMuted);
    doc.text(tile.sub, tx + 4, y + 22);
  });

  y += tileH + 9;

  // Candidate & Role Profile Card
  const details = [
    ["Candidate Name", candidateName],
    ...(candidateEmail ? [["Email", candidateEmail]] : []),
    ["Target Job Role", jobRole],
    ["Match Assessment", assessment.label],
    ["Report Date", reportDate],
  ];

  const detailsH = 12 + details.length * 7.5;
  ensureSpace(detailsH + 6);
  setColor(doc, COLORS.cardLight, "fill");
  setColor(doc, COLORS.cardBorder, "draw");
  doc.roundedRect(PAGE.marginX, y, CONTENT_WIDTH, detailsH, 2.5, 2.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  setColor(doc, COLORS.textDark);
  doc.text("Profile & Role Overview", PAGE.marginX + 5, y + 7.5);

  let dy = y + 14.5;
  details.forEach(([label, value]) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    setColor(doc, COLORS.textMuted);
    doc.text(`${label}:`, PAGE.marginX + 5, dy);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    setColor(doc, COLORS.textDark);
    const valLines = doc.splitTextToSize(value, CONTENT_WIDTH - 52);
    doc.text(valLines[0] || "", PAGE.marginX + 44, dy);
    dy += 7.5;
  });

  y += detailsH + 9;

  // Match score progress bar
  if (matchScore !== null) {
    ensureSpace(18);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    setColor(doc, COLORS.textDark);
    doc.text("ATS Resume Compatibility", PAGE.marginX, y + 3.5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    setColor(doc, assessment.color);
    doc.text(`${matchScore}% - ${assessment.label}`, PAGE.marginX + CONTENT_WIDTH, y + 3.5, {
      align: "right",
    });
    y += 7;

    setColor(doc, [229, 231, 235], "fill");
    doc.roundedRect(PAGE.marginX, y, CONTENT_WIDTH, 4.5, 2, 2, "F");
    const filledW = Math.max(4, (Math.min(100, Math.max(0, matchScore)) / 100) * CONTENT_WIDTH);
    setColor(doc, assessment.color, "fill");
    doc.roundedRect(PAGE.marginX, y, filledW, 4.5, 2, 2, "F");
    y += 12;
  }

  // Identified Skill Gaps
  ensureSpace(20);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  setColor(doc, COLORS.textDark);
  doc.text("Identified Skill Gaps", PAGE.marginX, y + 4);
  y += 8;

  if (!skillGaps.length) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9.5);
    setColor(doc, COLORS.textMuted);
    doc.text("No major skill gaps were reported for this role.", PAGE.marginX, y + 3.5);
    y += 8;
  } else {
    skillGaps.forEach((gapItem) => {
      const skillText = sanitizeText(gapItem?.skill) || "Unnamed skill";
      const sev = getSeverityStyle(gapItem?.severity);
      const skillLines = doc.splitTextToSize(skillText, CONTENT_WIDTH - 34);
      const rowH = Math.max(9.5, skillLines.length * 4.5 + 5);

      ensureSpace(rowH + 1.5);
      setColor(doc, sev.bg, "fill");
      setColor(doc, COLORS.cardBorder, "draw");
      doc.setLineWidth(0.25);
      doc.roundedRect(PAGE.marginX, y, CONTENT_WIDTH, rowH, 1.8, 1.8, "FD");

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      setColor(doc, COLORS.textDark);
      doc.text(skillLines, PAGE.marginX + 4, y + 6);

      // Severity badge
      const badgeW = 20;
      const badgeH = 5.4;
      const bx = PAGE.marginX + CONTENT_WIDTH - badgeW - 3.5;
      const by = y + (rowH - badgeH) / 2;
      setColor(doc, sev.color, "fill");
      doc.roundedRect(bx, by, badgeW, badgeH, 1.5, 1.5, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.8);
      setColor(doc, COLORS.white);
      doc.text(sev.label, bx + badgeW / 2, by + 3.7, { align: "center" });

      y += rowH + 2.2;
    });
  }

  // Brief assessment note
  y += 4;
  ensureSpace(18);
  setColor(doc, COLORS.cardLight, "fill");
  setColor(doc, COLORS.cardBorder, "draw");
  doc.roundedRect(PAGE.marginX, y, CONTENT_WIDTH, 16, 2, 2, "FD");
  setColor(doc, COLORS.pink, "fill");
  doc.rect(PAGE.marginX, y, 1.4, 16, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  setColor(doc, COLORS.textBody);
  const noteLines = doc.splitTextToSize(
    `This report compiles all ${techQuestions.length} technical questions, ${behavioralQuestions.length} behavioral questions, ${skillGaps.length} skill gaps, and the full ${roadmap.length}-day personalized roadmap generated for the ${jobRole} role.`,
    CONTENT_WIDTH - 10,
  );
  doc.text(noteLines, PAGE.marginX + 5, y + 6.5);
  y += 20;

  // ══════════════════════════════════════════════════════════════
  // SECTION 2: TECHNICAL QUESTIONS AND ANSWERS
  // ══════════════════════════════════════════════════════════════
  doc.addPage();
  y = PAGE.marginTop;
  const sec2Page = doc.internal.getNumberOfPages();

  drawSectionHeading(
    "2",
    "Technical Questions and Answers",
    `Complete set of all ${techQuestions.length} generated technical questions, interviewer intentions, and detailed answers.`,
  );
  renderQuestionSection(techQuestions, { isBehavioral: false });

  // ══════════════════════════════════════════════════════════════
  // SECTION 3: BEHAVIORAL QUESTIONS AND ANSWERS
  // ══════════════════════════════════════════════════════════════
  doc.addPage();
  y = PAGE.marginTop;
  const sec3Page = doc.internal.getNumberOfPages();

  drawSectionHeading(
    "3",
    "Behavioral Questions and Answers",
    `Complete set of all ${behavioralQuestions.length} generated behavioral questions and full model answers.`,
  );
  renderQuestionSection(behavioralQuestions, { isBehavioral: true });

  // ══════════════════════════════════════════════════════════════
  // SECTION 4: PERSONALIZED LEARNING ROADMAP
  // ══════════════════════════════════════════════════════════════
  doc.addPage();
  y = PAGE.marginTop;
  const sec4Page = doc.internal.getNumberOfPages();

  drawSectionHeading(
    "4",
    "Personalized Learning Roadmap",
    `Complete ${roadmap.length}-day preparation plan tailored to your identified skill gaps and target role.`,
  );

  // Recap skill gaps at top of roadmap
  if (skillGaps.length > 0) {
    ensureSpace(16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    setColor(doc, COLORS.textDark);
    doc.text("Target Skill Gaps Addressed:", PAGE.marginX, y + 3.5);
    y += 6;

    const gapList = skillGaps
      .map((g) => `${sanitizeText(g?.skill)} (${String(g?.severity || "low").toUpperCase()})`)
      .join("  |  ");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    setColor(doc, COLORS.textBody);
    const gapLines = doc.splitTextToSize(gapList, CONTENT_WIDTH);
    doc.text(gapLines, PAGE.marginX, y + 3);
    y += gapLines.length * 4.4 + 5;
  }

  if (!roadmap.length) {
    ensureSpace(14);
    setColor(doc, COLORS.cardLight, "fill");
    setColor(doc, COLORS.cardBorder, "draw");
    doc.roundedRect(PAGE.marginX, y, CONTENT_WIDTH, 14, 2, 2, "FD");
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9.5);
    setColor(doc, COLORS.textMuted);
    doc.text("No preparation roadmap was found in this report.", PAGE.marginX + 5, y + 8.5);
    y += 18;
  } else {
    roadmap.forEach((dayItem, idx) => {
      const dayNumber = dayItem?.day ?? idx + 1;
      const focusText = sanitizeText(dayItem?.focus) || "Focused Study Session";
      const tasks = Array.isArray(dayItem?.tasks) ? dayItem.tasks : [];

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      const focusLines = doc.splitTextToSize(focusText, CONTENT_WIDTH - 28);
      const headH = Math.max(11, focusLines.length * 5 + 5);

      ensureSpace(headH + 16);

      // Day header bar
      setColor(doc, COLORS.cardLight, "fill");
      setColor(doc, COLORS.cardBorder, "draw");
      doc.setLineWidth(0.3);
      doc.roundedRect(PAGE.marginX, y, CONTENT_WIDTH, headH, 2, 2, "FD");

      // Day badge
      const badgeW = 19;
      const badgeH = 6;
      setColor(doc, COLORS.pink, "fill");
      doc.roundedRect(PAGE.marginX + 3, y + (headH - badgeH) / 2, badgeW, badgeH, 1.5, 1.5, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.8);
      setColor(doc, COLORS.white);
      doc.text(`DAY ${dayNumber}`, PAGE.marginX + 3 + badgeW / 2, y + (headH - badgeH) / 2 + 4.2, {
        align: "center",
      });

      // Focus title
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      setColor(doc, COLORS.textDark);
      doc.text(focusLines, PAGE.marginX + 26, y + 7);
      y += headH + 3.5;

      // Tasks list
      if (!tasks.length) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(9);
        setColor(doc, COLORS.textMuted);
        doc.text("No tasks listed for this day.", PAGE.marginX + 6, y + 3.2);
        y += 5.5;
      } else {
        tasks.forEach((rawTask) => {
          const taskText = sanitizeText(rawTask);
          if (!taskText) return;
          doc.setFont("helvetica", "normal");
          doc.setFontSize(9.4);
          setColor(doc, COLORS.textBody);
          const wrapped = doc.splitTextToSize(taskText, CONTENT_WIDTH - 12);
          wrapped.forEach((wl, lineIdx) => {
            ensureSpace(5);
            if (lineIdx === 0) {
              setColor(doc, COLORS.purple, "fill");
              doc.circle(PAGE.marginX + 5, y + 2.1, 0.85, "F");
              setColor(doc, COLORS.textBody);
            }
            doc.text(wl, PAGE.marginX + 9, y + 3.3);
            y += 4.6;
          });
          y += 1;
        });
      }

      y += 4.5;
    });
  }

  // ══════════════════════════════════════════════════════════════
  // FILL TABLE OF CONTENTS (Page 2) WITH REAL PAGE NUMBERS
  // ══════════════════════════════════════════════════════════════
  doc.setPage(tocPageNumber);
  y = PAGE.marginTop + 6;
  drawAccentBar(doc, PAGE.marginX, y, 22, 1.5);
  y += 8;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  setColor(doc, COLORS.textDark);
  doc.text("Table of Contents", PAGE.marginX, y);
  y += 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  setColor(doc, COLORS.textMuted);
  doc.text(
    "Navigate directly through each section of your interview preparation report.",
    PAGE.marginX,
    y,
  );
  y += 14;

  const tocItems = [
    {
      num: "01",
      title: "Interview Preparation Summary",
      desc: "Match score, assessment, role snapshot, and identified skill gaps",
      page: sec1Page,
    },
    {
      num: "02",
      title: "Technical Questions and Answers",
      desc: `All ${techQuestions.length} technical questions, intentions, and detailed answers`,
      page: sec2Page,
    },
    {
      num: "03",
      title: "Behavioral Questions and Answers",
      desc: `All ${behavioralQuestions.length} behavioral questions and STAR-formatted answers`,
      page: sec3Page,
    },
    {
      num: "04",
      title: "Personalized Learning Roadmap",
      desc: `Complete ${roadmap.length}-day study schedule and recommended tasks`,
      page: sec4Page,
    },
  ];

  tocItems.forEach((item) => {
    setColor(doc, COLORS.cardLight, "fill");
    setColor(doc, COLORS.cardBorder, "draw");
    doc.setLineWidth(0.3);
    doc.roundedRect(PAGE.marginX, y, CONTENT_WIDTH, 22, 2.5, 2.5, "FD");

    // Section number pill
    setColor(doc, COLORS.pink, "fill");
    doc.roundedRect(PAGE.marginX + 5, y + 6, 10, 10, 2, 2, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    setColor(doc, COLORS.white);
    doc.text(item.num, PAGE.marginX + 10, y + 12.4, { align: "center" });

    // Title & subtitle
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    setColor(doc, COLORS.textDark);
    doc.text(item.title, PAGE.marginX + 20, y + 9.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    setColor(doc, COLORS.textMuted);
    doc.text(item.desc, PAGE.marginX + 20, y + 15.5);

    // Page number badge on right
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    setColor(doc, COLORS.purple);
    doc.text(`Page ${item.page}`, PAGE.marginX + CONTENT_WIDTH - 6, y + 12.5, {
      align: "right",
    });

    y += 28;
  });

  // ══════════════════════════════════════════════════════════════
  // RUNNING HEADERS & FOOTERS (All pages except cover page 1)
  // ══════════════════════════════════════════════════════════════
  const totalPages = doc.internal.getNumberOfPages();
  const shortRole = jobRole.length > 42 ? `${jobRole.slice(0, 39)}...` : jobRole;

  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);

    // Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    setColor(doc, COLORS.textMuted);
    doc.text("AI Resume Analyzer - Interview Preparation Report", PAGE.marginX, 11.5);

    doc.setFont("helvetica", "normal");
    doc.text(shortRole, PAGE.marginX + CONTENT_WIDTH, 11.5, { align: "right" });

    setColor(doc, COLORS.cardBorder, "draw");
    doc.setLineWidth(0.25);
    doc.line(PAGE.marginX, 14, PAGE.marginX + CONTENT_WIDTH, 14);

    // Footer
    doc.line(
      PAGE.marginX,
      PAGE.height - 12,
      PAGE.marginX + CONTENT_WIDTH,
      PAGE.height - 12,
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    setColor(doc, COLORS.textMuted);
    doc.text("Personal Interview Preparation Guide", PAGE.marginX, PAGE.height - 7.5);
    doc.text(
      `Page ${p} of ${totalPages}`,
      PAGE.marginX + CONTENT_WIDTH,
      PAGE.height - 7.5,
      { align: "right" },
    );
  }

  const filename = "AI_Resume_Analyzer_Interview_Report.pdf";
  doc.save(filename);
  return { filename, totalPages };
}
