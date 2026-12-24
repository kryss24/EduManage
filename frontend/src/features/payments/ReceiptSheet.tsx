import { useId, type ReactNode } from "react";
import type { PaymentReceiptDetailDto } from "../../api/types/payments";
import {
  formatDateFr,
  formatDateTimeFr,
  formatFcfaInWords,
  formatMoney,
} from "../../utils/formatters";
import { PAYMENT_METHOD_LABELS } from "../../utils/paymentStatus";

/** Mention du formulaire, complétée sur une ligne d'écriture. */
function FilledLine({
  label,
  children,
  handwritten = false,
  className = "sm:col-span-6",
}: {
  label: string;
  children: ReactNode;
  handwritten?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`flex min-w-0 flex-wrap items-baseline gap-x-2 border-b border-[#a9b8cf] pb-0.5 ${className}`}
    >
      <dt className="text-xs leading-7 text-[var(--color-text-muted)]">
        {label}
      </dt>
      <dd
        className={`leading-7 text-[var(--color-brand-navy)] ${
          handwritten ? "font-cursive text-base" : "text-sm font-semibold"
        }`}
      >
        {children}
      </dd>
    </div>
  );
}

function StubLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[10px] text-[var(--color-text-muted)]">{label}</dt>
      <dd className="border-b border-[var(--color-ruling)] pb-0.5 text-xs font-semibold text-[var(--color-brand-navy)] break-words">
        {children}
      </dd>
    </div>
  );
}

/** Coup de tampon encreur, légèrement de travers. */
function InkStamp({
  schoolName,
  city,
  cancelled,
}: {
  schoolName: string;
  city: string;
  cancelled: boolean;
}) {
  const id = useId();
  const ink = cancelled ? "#b91c1c" : "#27469b";
  const name = schoolName.replace(/^\[DEMO\]\s*/i, "").toUpperCase();

  return (
    <svg
      className="h-28 w-28 shrink-0 -rotate-12 opacity-85"
      viewBox="0 0 120 120"
      fill={ink}
      textAnchor="middle"
      aria-hidden="true"
    >
      <defs>
        <path id={`${id}-top`} d="M18 60a42 42 0 0 1 84 0" />
        <path id={`${id}-bottom`} d="M11 60a49 49 0 0 0 98 0" />
      </defs>
      <circle
        cx="60"
        cy="60"
        r="57"
        fill="none"
        stroke={ink}
        strokeWidth="2.5"
      />
      <circle cx="60" cy="60" r="37" fill="none" stroke={ink} strokeWidth="1" />
      {/* La taille s'adapte pour que les noms longs tiennent sur le demi-cercle. */}
      <text fontSize={Math.min(10, 190 / name.length)} fontWeight="700">
        <textPath href={`#${id}-top`} startOffset="50%">
          {name}
        </textPath>
      </text>
      <text fontSize="9" fontWeight="700">
        <textPath href={`#${id}-bottom`} startOffset="50%">
          · {city.toUpperCase()} ·
        </textPath>
      </text>
      <rect
        x="22"
        y="47"
        width="76"
        height="26"
        fill="#ffffff"
        stroke={ink}
        strokeWidth="2"
      />
      <text x="60" y="66" fontSize="17" fontWeight="800">
        {cancelled ? "ANNULÉ" : "PAYÉ"}
      </text>
    </svg>
  );
}

/** Feuille d'un carnet de reçus à souche : la souche reste à l'école. */
export function ReceiptSheet({
  receipt,
}: {
  receipt: PaymentReceiptDetailDto;
}) {
  const isCancelled = receipt.status === "CANCELLED";
  const paidAt = formatDateTimeFr(receipt.paid_at);
  const paidOn = paidAt.slice(0, 10);
  const amount = (
    <span
      className={
        isCancelled
          ? "line-through decoration-2 text-[var(--color-danger)]"
          : ""
      }
    >
      {formatMoney(receipt.amount)}
    </span>
  );

  return (
    <article className="receipt-sheet relative grid border border-[#b9c6d8] bg-white sm:grid-cols-[12.5rem_1fr] print:grid-cols-[10rem_1fr]">
      {["top-0", "top-1/2", "top-full"].map((position) => (
        <span
          key={position}
          aria-hidden="true"
          className={`absolute left-[12.5rem] print:left-[10rem] ${position} hidden h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#b9c6d8] bg-white sm:block`}
        />
      ))}
      <section
        aria-label="Souche conservée par l’école"
        className="receipt-stub hidden flex-col gap-4 px-5 py-6 sm:flex"
      >
        <p className="text-sm font-bold text-[var(--color-brand-navy)]">
          Souche
        </p>
        <dl className="space-y-3">
          <StubLine label="N°">{receipt.receipt_number}</StubLine>
          <StubLine label="Date">{paidOn}</StubLine>
          <StubLine label="Élève">{receipt.student_name}</StubLine>
          <StubLine label="Classe">{receipt.classroom_name}</StubLine>
          <StubLine label="Motif">{receipt.installment_label}</StubLine>
          <StubLine label="Montant">{amount}</StubLine>
          <StubLine label="Caissier">{receipt.recorded_by_name}</StubLine>
        </dl>
      </section>

      <section
        aria-label="Reçu remis à la famille"
        className="min-w-0 px-4 py-5 sm:px-7 sm:py-6"
      >
        {/* Pas de <header> : la feuille de style d'impression les masque. */}
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 print:flex-nowrap">
          <div className="min-w-0">
            <h3 className="font-cursive text-xl leading-relaxed text-[var(--color-brand-navy)]">
              {receipt.school_name}
            </h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              {receipt.school_city} · Année scolaire{" "}
              {receipt.academic_year_label}
            </p>
          </div>
          <div className="shrink-0 sm:text-right">
            <p className="text-sm font-semibold text-[var(--color-brand-navy)]">
              Reçu de scolarité
            </p>
            <p className="text-lg font-bold tabular-nums text-[#c2412d]">
              N° {receipt.receipt_number}
            </p>
          </div>
        </div>

        <p className="mt-4 ml-auto w-fit border-4 border-double border-[var(--color-brand-navy)] px-5 py-1.5 text-2xl font-bold tabular-nums whitespace-nowrap text-[var(--color-brand-navy)]">
          {amount}
        </p>

        {isCancelled && (
          <div className="mt-4 border-l-4 border-[var(--color-danger)] pl-3 text-sm text-[var(--color-danger)]">
            <p className="font-bold">
              Paiement annulé le {formatDateFr(receipt.cancelled_at)} par{" "}
              {receipt.cancelled_by_name ?? "—"}
            </p>
            {receipt.cancellation_reason && (
              <p>Motif : {receipt.cancellation_reason}</p>
            )}
          </div>
        )}

        <dl className="mt-4 grid gap-x-5 gap-y-1.5 sm:grid-cols-6">
          <FilledLine label="Reçu de la famille de l’élève" handwritten>
            {receipt.student_name}
          </FilledLine>
          <FilledLine label="Matricule" className="sm:col-span-4">
            {receipt.student_matricule}
          </FilledLine>
          <FilledLine label="Classe" className="sm:col-span-2">
            {receipt.classroom_name}
          </FilledLine>
          <FilledLine label="Arrêté le présent reçu à la somme de" handwritten>
            {formatFcfaInWords(receipt.amount)}
          </FilledLine>
          <FilledLine label="Pour" handwritten>
            Frais de scolarité, {receipt.installment_label}
          </FilledLine>
          <FilledLine label="Mode de règlement" className="sm:col-span-3">
            {PAYMENT_METHOD_LABELS[receipt.payment_method]}
          </FilledLine>
          <FilledLine label="Le" className="sm:col-span-3">
            {paidOn} à {paidAt.slice(-5)}
          </FilledLine>
          {receipt.note && (
            <FilledLine label="Observations">{receipt.note}</FilledLine>
          )}
        </dl>

        <footer className="mt-5">
          <p className="text-xs text-[var(--color-text-muted)]">
            Fait à {receipt.school_city}, le {paidOn}
          </p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 text-xs">
            <div className="min-w-32 flex-1">
              <p className="text-[var(--color-text-muted)]">Le caissier</p>
              <p className="mt-6 border-b border-[#8296b3] pb-0.5 text-sm font-semibold text-[var(--color-brand-navy)]">
                {receipt.recorded_by_name}
              </p>
            </div>
            <InkStamp
              schoolName={receipt.school_name}
              city={receipt.school_city}
              cancelled={isCancelled}
            />
            <div className="min-w-32 flex-1">
              <p className="text-[var(--color-text-muted)]">
                Signature du parent
              </p>
              <p
                aria-hidden="true"
                className="mt-6 border-b border-[#8296b3] pb-0.5 text-sm"
              >
                &nbsp;
              </p>
            </div>
          </div>
          <p className="mt-4 text-[11px] text-[var(--color-text-muted)]">
            {isCancelled
              ? "Ce reçu est annulé : il ne fait plus foi du versement indiqué ci-dessus."
              : "Reçu à conserver. Il fait foi du versement indiqué ci-dessus."}
          </p>
        </footer>
      </section>
    </article>
  );
}
