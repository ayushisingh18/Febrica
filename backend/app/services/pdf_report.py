from __future__ import annotations

import io
from datetime import datetime, timezone
from typing import Any
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

NAVY = colors.HexColor("#0F172A")
SLATE = colors.HexColor("#334155")
LIGHT_BG = colors.HexColor("#F1F5F9")
ACCENT = colors.HexColor("#3B82F6")
BORDER = colors.HexColor("#CBD5E1")
WARN_BG = colors.HexColor("#FEF3C7")
WARN_TEXT = colors.HexColor("#92400E")


def _styled_table(data: list[list[Any]], col_widths: list[float] | None = None) -> Table:
    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 9),
                ("FONTSIZE", (0, 1), (-1, -1), 8.5),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    return tbl


def build_pdf_report(report_data: dict[str, Any]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=0.6 * inch,
        rightMargin=0.6 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
        title=f"SynthForge Report - {report_data.get('job', {}).get('job_name', '')}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "SFTitle", parent=styles["Heading1"], fontSize=20, textColor=NAVY, spaceAfter=4
    )
    subtitle_style = ParagraphStyle(
        "SFSubtitle", parent=styles["Normal"], fontSize=9.5, textColor=SLATE, spaceAfter=14
    )
    h2_style = ParagraphStyle(
        "SFH2", parent=styles["Heading2"], fontSize=12.5, textColor=ACCENT, spaceBefore=14, spaceAfter=6
    )
    body_style = ParagraphStyle(
        "SFBody", parent=styles["Normal"], fontSize=9, textColor=NAVY, leading=13, spaceAfter=4
    )
    warn_style = ParagraphStyle(
        "SFWarn", parent=styles["Normal"], fontSize=8.5, textColor=WARN_TEXT, leading=12
    )

    story: list[Any] = []
    job = report_data.get("job", {})
    dataset = report_data.get("dataset", {})
    ev = report_data.get("evaluation") or {}
    priv = report_data.get("privacy") or {}

    story.append(Paragraph("SynthForge Evaluation & Privacy Report", title_style))
    story.append(
        Paragraph(
            f"Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}  •  "
            f"Job: {job.get('job_name', 'N/A')}  •  Algorithm: {str(job.get('algorithm', '')).replace('_', ' ').upper()}",
            subtitle_style,
        )
    )

    # Executive Summary Table
    story.append(Paragraph("1. Executive Summary", h2_style))
    summary_rows = [
        ["Metric", "Value", "Metric", "Value"],
        [
            "Dataset",
            str(dataset.get("name", "N/A"))[:28],
            "Overall Quality",
            f"{ev.get('overall_quality_score'):.1f}%" if ev.get("overall_quality_score") is not None else "N/A",
        ],
        [
            "Original Rows",
            f"{dataset.get('row_count', 0):,}",
            "Statistical Similarity",
            f"{ev.get('statistical_score'):.1f}%" if ev.get("statistical_score") is not None else "N/A",
        ],
        [
            "Generated Rows",
            f"{job.get('generated_rows', 0):,}",
            "ML Utility (TSTR)",
            f"{ev.get('ml_utility_score'):.1f}%" if ev.get("ml_utility_score") is not None else "N/A",
        ],
        [
            "Execution Time",
            f"{job.get('execution_time_sec', 0):.2f}s" if job.get("execution_time_sec") is not None else "N/A",
            "Privacy Risk Level",
            f"{str(priv.get('overall_risk_level', 'N/A')).upper()} ({priv.get('risk_score', 'N/A')}/100)",
        ],
        [
            "Random Seed",
            str(job.get("random_seed", "N/A")),
            "Exact Matches",
            f"{priv.get('exact_duplicate_count', 0)} ({priv.get('exact_duplicate_rate', 0)}%)",
        ],
    ]
    story.append(_styled_table(summary_rows, [1.5 * inch, 2.1 * inch, 1.65 * inch, 2.0 * inch]))
    story.append(Spacer(1, 6))
    story.append(
        Paragraph(
            "<i>Note: The overall quality score is a convenience summary (60% statistical similarity, 40% ML utility when available). "
            "Always inspect individual column metrics and privacy indicators below before making release decisions.</i>",
            body_style,
        )
    )

    # Statistical Similarity
    stat_details = ev.get("statistical_details") or {}
    if stat_details:
        story.append(Paragraph("2. Statistical Similarity", h2_style))
        story.append(
            Paragraph(
                f"Column Distribution Score: <b>{stat_details.get('column_distribution_score', 'N/A')}%</b>  |  "
                f"Correlation Similarity: <b>{stat_details.get('correlation_similarity_score', 'N/A')}%</b>  |  "
                f"Mean KS Statistic: <b>{stat_details.get('mean_ks_statistic', 'N/A')}</b>  |  "
                f"Mean JS Divergence: <b>{stat_details.get('mean_js_divergence', 'N/A')}</b>",
                body_style,
            )
        )
        num_metrics = stat_details.get("numerical_metrics") or []
        if num_metrics:
            rows = [["Numerical Column", "Sim %", "KS Stat", "JS Div", "Real Mean", "Synth Mean", "Real Std", "Synth Std"]]
            for m in num_metrics[:18]:
                rows.append(
                    [
                        m["column"][:22],
                        f"{m['similarity_score']:.1f}%",
                        f"{m['ks_statistic']:.3f}",
                        f"{m['js_divergence']:.3f}",
                        f"{m['real_mean']:.2f}",
                        f"{m['synth_mean']:.2f}",
                        f"{m['real_std']:.2f}",
                        f"{m['synth_std']:.2f}",
                    ]
                )
            story.append(_styled_table(rows))
            story.append(Spacer(1, 6))

        cat_metrics = stat_details.get("categorical_metrics") or []
        if cat_metrics:
            rows = [["Categorical Column", "Sim %", "TVD", "JS Div", "Real Uniq", "Synth Uniq", "Coverage %"]]
            for m in cat_metrics[:15]:
                rows.append(
                    [
                        m["column"][:24],
                        f"{m['similarity_score']:.1f}%",
                        f"{m['tvd']:.3f}",
                        f"{m['js_divergence']:.3f}",
                        str(m["real_unique"]),
                        str(m["synth_unique"]),
                        f"{m['category_coverage_pct']:.1f}%",
                    ]
                )
            story.append(_styled_table(rows))

    # ML Utility (TSTR)
    ml_details = ev.get("ml_utility_details") or {}
    if ml_details:
        story.append(Paragraph("3. Machine Learning Utility (Train on Synthetic, Test on Real)", h2_style))
        if ml_details.get("available"):
            story.append(
                Paragraph(
                    f"Task: <b>{str(ml_details.get('task_type', '')).title()}</b>  |  "
                    f"Target: <b>{ml_details.get('target_column')}</b>  |  "
                    f"Real Test Holdout: <b>{ml_details.get('real_test_rows')} rows</b>",
                    body_style,
                )
            )
            if ml_details.get("task_type") == "classification":
                rows = [["Model", "Real F1", "Synth F1", "Real Acc", "Synth Acc", "Real AUC", "Synth AUC", "Retention"]]
                for m in ml_details.get("models", []):
                    r, s = m["real"], m["synthetic"]
                    rows.append(
                        [
                            m["model"],
                            f"{r['f1_score']:.3f}",
                            f"{s['f1_score']:.3f}",
                            f"{r['accuracy']:.3f}",
                            f"{s['accuracy']:.3f}",
                            f"{r['roc_auc']:.3f}" if r.get("roc_auc") is not None else "—",
                            f"{s['roc_auc']:.3f}" if s.get("roc_auc") is not None else "—",
                            f"{m['utility_retention_pct']:.1f}%",
                        ]
                    )
                story.append(_styled_table(rows))
            else:
                rows = [["Model", "Real RMSE", "Synth RMSE", "Real MAE", "Synth MAE", "Real R²", "Synth R²", "Retention"]]
                for m in ml_details.get("models", []):
                    r, s = m["real"], m["synthetic"]
                    rows.append(
                        [
                            m["model"],
                            f"{r['rmse']:.2f}",
                            f"{s['rmse']:.2f}",
                            f"{r['mae']:.2f}",
                            f"{s['mae']:.2f}",
                            f"{r['r2']:.3f}",
                            f"{s['r2']:.3f}",
                            f"{m['utility_retention_pct']:.1f}%",
                        ]
                    )
                story.append(_styled_table(rows))
        else:
            story.append(Paragraph(f"Not available: {ml_details.get('reason', 'N/A')}", body_style))

    # Privacy Assessment
    if priv:
        story.append(Paragraph("4. Privacy Risk Assessment & Limitations", h2_style))
        metrics = priv.get("metrics") or {}
        dcr = metrics.get("nearest_neighbor_dcr", {})
        nndr = metrics.get("memorization_nndr", {})
        mia = metrics.get("membership_inference_proxy", {})
        attr = metrics.get("attribute_disclosure", {})
        priv_rows = [
            ["Privacy Indicator", "Measured Value"],
            ["Exact Duplicate Rows", f"{priv.get('exact_duplicate_count', 0)} ({priv.get('exact_duplicate_rate', 0)}%)"],
            ["Median DCR (Synth→Real vs Real→Real)", f"{dcr.get('median_synth_to_real', 'N/A')} vs {dcr.get('median_real_to_real_baseline', 'N/A')} (ratio {dcr.get('ratio_sr_to_rr', 'N/A')})"],
            ["Near-Copy / Memorization Indicator", f"{nndr.get('near_copy_rate_pct', 'N/A')}%  |  Low NNDR (<0.5): {nndr.get('low_nndr_rate_pct', 'N/A')}%"],
            ["Membership Inference Proxy AUC", f"{mia.get('auc', 'N/A')} (advantage {mia.get('advantage', 'N/A')})"],
            ["Attribute Disclosure Alignment", f"{attr.get('sensitive_alignment_pct', 'N/A')}% (QI match rate: {attr.get('qi_match_rate_pct', 'N/A')}%)"],
        ]
        story.append(_styled_table(priv_rows, [2.75 * inch, 4.5 * inch]))
        story.append(Spacer(1, 8))

        warn_box = Table(
            [[Paragraph("<br/>".join(f"• {w}" for w in priv.get("warnings", [])), warn_style)]],
            colWidths=[7.25 * inch],
        )
        warn_box.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), WARN_BG),
                    ("BOX", (0, 0), (-1, -1), 0.75, colors.HexColor("#F59E0B")),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(warn_box)
        story.append(Spacer(1, 6))
        story.append(Paragraph("<b>Limitations:</b>", body_style))
        for lim in priv.get("limitations", []):
            story.append(Paragraph(f"– {lim}", body_style))

    doc.build(story)
    return buf.getvalue()
