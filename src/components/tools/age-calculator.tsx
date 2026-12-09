"use client";

import { useMemo, useState } from "react";
import { Cake, CalendarClock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function diffAge(dob: Date, now: Date) {
  let years = now.getFullYear() - dob.getFullYear();
  let months = now.getMonth() - dob.getMonth();
  /* the anniversary day in "now"'s month, clamped to that month's length —
     a Jan 31 birthday read on Mar 1 is 1 month + 1 day, never "-1 days" */
  const anchorDay = Math.min(
    dob.getDate(),
    new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(),
  );
  let days = now.getDate() - anchorDay;
  if (days < 0) {
    months -= 1;
    // borrow from the month before "now", with the same day clamping
    const prevMonthLen = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    const prevAnchor = Math.min(dob.getDate(), prevMonthLen);
    days = now.getDate() + prevMonthLen - prevAnchor;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
}

function nextBirthday(dob: Date, now: Date) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(today.getFullYear(), dob.getMonth(), dob.getDate());
  const isLeapBirthday =
    dob.getMonth() === 1 && dob.getDate() === 29;
  if (isLeapBirthday && !isLeapYear(next.getFullYear())) {
    next = new Date(today.getFullYear(), 1, 28);
  }
  if (next < today) {
    next = new Date(today.getFullYear() + 1, dob.getMonth(), dob.getDate());
    if (isLeapBirthday && !isLeapYear(next.getFullYear())) {
      next = new Date(today.getFullYear() + 1, 1, 28);
    }
  }
  const days = Math.round((next.getTime() - today.getTime()) / 86400000);
  return { days, date: next };
}

function isLeapYear(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function AgeCalculator() {
  const [dob, setDob] = useState("");
  /* v1.2.0: "age as on date" — the date to calculate the age AT; empty = today.
     Forms often ask for the age on a specific cut-off date, not today's. */
  const [asOf, setAsOf] = useState("");

  const todayIso = new Date().toISOString().slice(0, 10);

  const result = useMemo(() => {
    if (!dob) return null;
    const birth = new Date(dob + "T00:00:00");
    if (Number.isNaN(birth.getTime())) return null;
    const now = new Date();
    if (asOf) {
      const reference = new Date(asOf + "T00:00:00");
      if (Number.isNaN(reference.getTime())) return null;
      if (reference > now) {
        return {
          error:
            "The as-of date is in the future — ages are calculated up to today. Leave it empty for today's age.",
        };
      }
      if (birth > reference) {
        return {
          error:
            "The date of birth is after the as-of date — check both dates.",
        };
      }
      const age = diffAge(birth, reference);
      return {
        age,
        next: null,
        asOfLabel: reference.toLocaleDateString(undefined, {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
      };
    }
    if (birth > now) return { error: "That date is in the future — check the date of birth." };
    const age = diffAge(birth, now);
    const next = nextBirthday(birth, now);
    return {
      age,
      next,
      weekday: next.date.toLocaleDateString(undefined, { weekday: "long" }),
      dateLabel: next.date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    };
  }, [dob, asOf]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex max-w-xs flex-col gap-1.5">
        <Label htmlFor="dob">Date of birth</Label>
        <Input
          id="dob"
          type="date"
          value={dob}
          max={asOf || todayIso}
          onChange={(e) => setDob(e.target.value)}
        />
      </div>

      <div className="flex max-w-xs flex-col gap-1.5">
        <Label htmlFor="as-of">Age as on — optional (empty = today)</Label>
        <Input
          id="as-of"
          type="date"
          value={asOf}
          max={todayIso}
          onChange={(e) => setAsOf(e.target.value)}
        />
      </div>

      {result && "error" in result && result.error && (
        <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-[13px] font-medium text-destructive">
          {result.error}
        </p>
      )}

      {result && !("error" in result) && (
        <>
          {result.asOfLabel && (
            <p className="flex items-center gap-2 text-[12.5px] font-medium text-muted-foreground">
              <CalendarClock className="size-4 shrink-0" aria-hidden="true" />
              Exact age as of{" "}
              <span className="font-bold text-foreground">
                {result.asOfLabel}
              </span>
            </p>
          )}
          <div
            className="grid grid-cols-3 gap-2.5"
            aria-live="polite"
            aria-label={result.asOfLabel ? "Exact age as of the chosen date" : "Exact age"}
          >
            {[
              { label: "Years", value: result.age.years },
              { label: "Months", value: result.age.months },
              { label: "Days", value: result.age.days },
            ].map((c) => (
              <div
                key={c.label}
                className="rounded-xl border border-border bg-card px-3.5 py-4 text-center"
              >
                <p className="font-display text-[26px] font-extrabold leading-none text-navy dark:text-[#8FB5F5]">
                  {c.value.toLocaleString()}
                </p>
                <p className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  {c.label}
                </p>
              </div>
            ))}
          </div>

          {result.next && (
            <div className="flex items-start gap-3 rounded-xl border border-mint/40 bg-mint/5 px-4 py-3.5">
              <Cake className="mt-0.5 size-[18px] shrink-0 text-mint-deep dark:text-mint" aria-hidden="true" />
              <p className="text-[13px] leading-relaxed text-foreground">
                {result.next.days === 0 ? (
                  <>
                    <span className="font-bold text-mint-deep dark:text-mint">
                      Happy birthday!
                    </span>{" "}
                    Today is the big day.
                  </>
                ) : (
                  <>
                    Next birthday:{" "}
                    <span className="font-bold">{result.dateLabel}</span> (a{" "}
                    {result.weekday}) — in{" "}
                    <span className="font-bold">
                      {result.next.days.toLocaleString()}{" "}
                      {result.next.days === 1 ? "day" : "days"}
                    </span>
                    .
                  </>
                )}
              </p>
            </div>
          )}

          {result.asOfLabel && (
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              The next-birthday countdown compares against today, so it is only
              shown when the as-of field is empty.
            </p>
          )}
        </>
      )}

      {!result && (
        <div className="flex items-center justify-center rounded-xl border-[1.6px] border-dashed border-border px-6 py-8">
          <p className="text-center text-[13px] font-medium text-muted-foreground">
            Pick a date of birth and the exact age appears here instantly.
          </p>
        </div>
      )}

      <p className="text-[12px] leading-relaxed text-muted-foreground">
        Ages are computed with real calendar months — including leap years — so
        the numbers are precise enough for official forms. Need the age on a
        specific cut-off date (school admissions, exam forms, visa counts)?
        Fill in the second field and the age is calculated as of that date.
      </p>
    </div>
  );
}
