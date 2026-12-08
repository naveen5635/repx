import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import type { AppData, Workout } from '../types';
import { byNewest, fmtDate, fmtDuration, fmtNum, fmtTime, fmtVolume, totals, workoutSetCount, workoutVolume } from './stats';
import { dateStamp, saveFile } from './backup';
import { METRICS, dateToTs } from './body';

const ACCENT: [number, number, number] = [28, 31, 36];
const MUTED: [number, number, number] = [110, 116, 125];

type Doc = jsPDF & { lastAutoTable?: { finalY: number } };

function header(doc: Doc, title: string, subtitle: string) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...ACCENT);
  doc.text(title, 14, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text(subtitle, 14, 25);
}

function addWorkout(doc: Doc, w: Workout, names: Map<string, string>, startY: number): number {
  let y = startY;
  if (y > 250) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...ACCENT);
  doc.text(w.name, 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(
    `${fmtDate(w.startedAt, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, ${fmtTime(w.startedAt)}  |  ` +
      `Duration ${fmtDuration(w.finishedAt - w.startedAt)}  |  ${workoutSetCount(w)} sets  |  ${fmtVolume(workoutVolume(w))} kg-reps`,
    14,
    y + 5.5,
  );
  const body = w.exercises.flatMap((we) =>
    we.sets.map((s, i) => [
      i === 0 ? names.get(we.exerciseId) ?? 'Exercise' : '',
      String(i + 1),
      `${fmtNum(s.weight)} kg`,
      String(s.reps),
      fmtVolume(s.weight * s.reps),
    ]),
  );
  autoTable(doc, {
    startY: y + 9,
    head: [['Exercise', 'Set', 'Weight', 'Reps', 'Volume (kg-reps)']],
    body,
    theme: 'striped',
    styles: { fontSize: 9, cellPadding: 1.8 },
    headStyles: { fillColor: ACCENT, textColor: [255, 255, 255] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 62 }, 1: { halign: 'center' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
    margin: { left: 14, right: 14 },
  });
  return (doc.lastAutoTable?.finalY ?? y + 20) + 12;
}

export async function exportHistoryPdf(data: AppData): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }) as Doc;
  const names = new Map(data.exercises.map((e) => [e.id, e.name]));
  const workouts = [...data.workouts].sort(byNewest);
  const t = totals(workouts);
  header(doc, 'REPX - Workout History', `Exported ${fmtDate(Date.now())}`);

  autoTable(doc, {
    startY: 31,
    head: [['Total workouts', 'Exercises trained', 'Total sets', 'Training volume']],
    body: [[String(t.workouts), String(t.exercises), String(t.sets), `${fmtVolume(t.volume)} kg-reps`]],
    theme: 'grid',
    styles: { fontSize: 10, halign: 'center' },
    headStyles: { fillColor: ACCENT, textColor: [255, 255, 255] },
    margin: { left: 14, right: 14 },
  });

  let y = (doc.lastAutoTable?.finalY ?? 40) + 12;
  if (!workouts.length) {
    doc.setFontSize(11);
    doc.setTextColor(...MUTED);
    doc.text('No workouts recorded yet.', 14, y);
  }
  for (const w of workouts) y = addWorkout(doc, w, names, y);

  if (data.measurements.length) {
    if (y > 240) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...ACCENT);
    doc.text('Body measurements', 14, y);
    autoTable(doc, {
      startY: y + 4,
      head: [['Date', ...METRICS.map((m) => `${m.label} (${m.unit})`)]],
      body: [...data.measurements]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((m) => [fmtDate(dateToTs(m.date)), ...METRICS.map((d) => (m.values[d.key] !== undefined ? fmtNum(m.values[d.key]!) : '-'))]),
      theme: 'striped',
      styles: { fontSize: 8, cellPadding: 1.6, halign: 'right' },
      columnStyles: { 0: { halign: 'left' } },
      headStyles: { fillColor: ACCENT, textColor: [255, 255, 255], halign: 'center' },
      margin: { left: 14, right: 14 },
    });
  }
  await saveFile(doc.output('blob'), `repx-workouts-${dateStamp()}.pdf`);
}

export async function exportWorkoutPdf(data: AppData, w: Workout): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }) as Doc;
  const names = new Map(data.exercises.map((e) => [e.id, e.name]));
  header(doc, 'REPX', `Workout report - exported ${fmtDate(Date.now())}`);
  addWorkout(doc, w, names, 36);
  await saveFile(doc.output('blob'), `repx-workout-${dateStamp(new Date(w.startedAt))}.pdf`);
}
