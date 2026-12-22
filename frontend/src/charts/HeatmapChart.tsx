import { useMemo } from 'react';
import { useTranslation } from '../i18n';
import { useTheme } from '../hooks/useTheme';

function colorForCorrelation(val: number, isDark: boolean): { bg: string; text: string } {
  const clamped = Math.max(-1, Math.min(1, val));
  const abs = Math.abs(clamped);
  if (abs < 0.08) {
    return isDark
      ? { bg: '#1B283F', text: '#9AA6B8' }
      : { bg: '#F7F5EF', text: '#606875' };
  }
  if (clamped > 0) {
    if (isDark) {
      const alpha = 0.22 + abs * 0.68;
      return {
        bg: `rgba(148, 179, 219, ${alpha.toFixed(2)})`,
        text: alpha > 0.55 ? '#0E1624' : '#E6ECF5',
      };
    }
    const alpha = 0.12 + abs * 0.82;
    return {
      bg: `rgba(23, 36, 58, ${alpha.toFixed(2)})`,
      text: alpha > 0.5 ? '#F7F5EF' : '#17243A',
    };
  }
  const alpha = 0.18 + abs * 0.68;
  return isDark
    ? {
        bg: `rgba(217, 155, 56, ${alpha.toFixed(2)})`,
        text: alpha > 0.55 ? '#1B1204' : '#FCE6BE',
      }
    : {
        bg: `rgba(154, 99, 20, ${alpha.toFixed(2)})`,
        text: alpha > 0.52 ? '#FFFFFF' : '#5C3B0C',
      };
}

function colorForDiff(val: number, isDark: boolean): { bg: string; text: string } {
  const abs = Math.min(1, Math.abs(val));
  if (abs < 0.04) {
    return isDark
      ? { bg: '#1B283F', text: '#9AA6B8' }
      : { bg: '#F7F5EF', text: '#606875' };
  }
  const alpha = 0.18 + abs * 0.7;
  return isDark
    ? { bg: `rgba(220, 88, 88, ${alpha.toFixed(2)})`, text: '#FFFFFF' }
    : {
        bg: `rgba(155, 44, 44, ${alpha.toFixed(2)})`,
        text: alpha > 0.48 ? '#FFFFFF' : '#7F1D1D',
      };
}

export function CorrelationHeatmap({
  columns,
  matrix,
  title,
  mode = 'corr',
}: {
  columns: string[];
  matrix: number[][];
  title?: string;
  mode?: 'corr' | 'diff';
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const truncated = useMemo(
    () => columns.map((c) => (c.length > 14 ? `${c.slice(0, 12)}…` : c)),
    [columns]
  );

  if (!columns.length || !matrix.length) {
    return (
      <div className="py-10 text-center text-sm text-[#898B8D]">
        {t('profiling.needTwoNumeric')}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      {title && (
        <h4 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#898B8D]">
          {title}
        </h4>
      )}
      <table className="border-collapse text-[11px]">
        <thead>
          <tr>
            <th className="p-1.5 text-left font-normal text-[#898B8D]" />
            {truncated.map((label, idx) => (
              <th
                key={`${columns[idx]}-${idx}`}
                title={columns[idx]}
                className="p-1.5 text-center font-medium text-[#263650] whitespace-nowrap"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, i) => (
            <tr key={`${columns[i]}-r${i}`}>
              <td
                title={columns[i]}
                className="pr-2.5 py-1 text-right font-medium text-[#263650] whitespace-nowrap"
              >
                {truncated[i]}
              </td>
              {row.map((val, j) => {
                const { bg, text } =
                  mode === 'diff'
                    ? colorForDiff(val, isDark)
                    : colorForCorrelation(val, isDark);
                return (
                  <td
                    key={`${i}-${j}`}
                    title={`${columns[i]} × ${columns[j]}: ${val.toFixed(3)}`}
                    style={{
                      backgroundColor: bg,
                      color: text,
                      borderColor: isDark ? '#141F31' : '#FFFFFF',
                    }}
                    className="font-tabular min-w-[48px] border px-1.5 py-2 text-center font-mono text-[10px]"
                  >
                    {val.toFixed(2)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[#606875]">
        {mode === 'corr' ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-[#9A6314]/80" /> {t('profiling.negCorr')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px] border border-[#E5E1D8] bg-[#F7F5EF]" /> {t('profiling.neutralCorr')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: isDark ? '#94B3DB' : '#17243A' }}
              />{' '}
              {t('profiling.posCorr')}
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px] border border-[#E5E1D8] bg-[#F7F5EF]" /> {t('profiling.lowDiv')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-[#9B2C2C]/80" /> {t('profiling.highDiv')}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
