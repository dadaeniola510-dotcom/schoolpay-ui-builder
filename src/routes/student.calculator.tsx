import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { PageHeader } from "@/components/student/StudentShell";

export const Route = createFileRoute("/student/calculator")({
  head: () => ({
    meta: [
      { title: "Scientific Calculator — SchoolPay Lite" },
      {
        name: "description",
        content:
          "A full scientific calculator with trigonometry, powers, roots, percentages and memory.",
      },
      { property: "og:title", content: "Scientific Calculator — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Trigonometry, powers, roots, percentages and memory — built for the exam hall.",
      },
    ],
  }),
  component: CalculatorPage,
});

type Pending = { value: number; op: string } | null;

const fmt = (n: number) => {
  if (!isFinite(n)) return "Error";
  const s = Number(n.toPrecision(12)).toString();
  return s.length > 14 ? Number(n).toExponential(6) : s;
};

function apply(a: number, b: number, op: string) {
  switch (op) {
    case "+":
      return a + b;
    case "−":
      return a - b;
    case "×":
      return a * b;
    case "÷":
      return a / b;
    case "xʸ":
      return Math.pow(a, b);
    case "mod":
      return a % b;
    default:
      return b;
  }
}

function CalculatorPage() {
  const [display, setDisplay] = useState("0");
  const [pending, setPending] = useState<Pending>(null);
  const [fresh, setFresh] = useState(true);
  const [memory, setMemory] = useState(0);
  const [degrees, setDegrees] = useState(true);
  const [tape, setTape] = useState("");

  const current = parseFloat(display) || 0;

  const pushDigit = (d: string) => {
    if (fresh) {
      setDisplay(d === "." ? "0." : d);
      setFresh(false);
      return;
    }
    if (d === "." && display.includes(".")) return;
    setDisplay(display === "0" && d !== "." ? d : display + d);
  };

  const setValue = (n: number) => {
    setDisplay(fmt(n));
    setFresh(true);
  };

  const chooseOp = (op: string) => {
    if (pending && !fresh) {
      const result = apply(pending.value, current, pending.op);
      setPending({ value: result, op });
      setDisplay(fmt(result));
      setTape(`${fmt(result)} ${op}`);
    } else {
      setPending({ value: current, op });
      setTape(`${fmt(current)} ${op}`);
    }
    setFresh(true);
  };

  const equals = () => {
    if (!pending) return;
    const result = apply(pending.value, current, pending.op);
    setTape(`${fmt(pending.value)} ${pending.op} ${fmt(current)} =`);
    setPending(null);
    setValue(result);
  };

  const unary = (fn: (n: number) => number, label: string) => {
    const result = fn(current);
    setTape(`${label}(${fmt(current)})`);
    setValue(result);
  };

  const trig = (fn: (n: number) => number, label: string) =>
    unary((n) => fn(degrees ? (n * Math.PI) / 180 : n), label);

  const clearAll = () => {
    setDisplay("0");
    setPending(null);
    setFresh(true);
    setTape("");
  };

  const Key = ({
    label,
    onClick,
    tone = "light",
    tall,
  }: {
    label: string;
    onClick: () => void;
    tone?: "light" | "navy" | "gold" | "muted";
    tall?: boolean;
  }) => {
    const tones = {
      light: "bg-pure-white text-ink-navy border border-hairline hover:bg-parchment",
      muted: "bg-parchment text-slate border border-hairline hover:text-ink-navy",
      navy: "bg-ink-navy text-parchment hover:opacity-90",
      gold: "bg-brass-gold text-ink-navy hover:opacity-90",
    } as const;
    return (
      <button
        onClick={onClick}
        className={`${tones[tone]} ${tall ? "row-span-2 h-full" : "h-14"} rounded-xl font-mono text-base transition-colors select-none sm:text-lg`}
      >
        {label}
      </button>
    );
  };

  return (
    <>
      <PageHeader
        title="Calculator"
        subtitle="Scientific functions, memory keys and a running tape. Works fully offline."
      />

      <div className="mx-auto max-w-xl">
        <div className="surface-card overflow-hidden">
          <div className="bg-ink-navy px-5 py-6 text-right">
            <p className="h-5 font-mono text-xs text-parchment/50">{tape || "\u00A0"}</p>
            <p className="mt-1 font-mono text-4xl break-all text-parchment sm:text-5xl">
              {display}
            </p>
            <div className="mt-2 flex justify-end gap-2 font-mono text-[11px] text-brass-gold-soft">
              {memory !== 0 && <span>M {fmt(memory)}</span>}
              <span>{degrees ? "DEG" : "RAD"}</span>
            </div>
          </div>

          <div className="grid auto-rows-[3.5rem] grid-cols-5 gap-2 p-3 sm:auto-rows-[4rem] sm:gap-2.5 sm:p-4">
            <Key label="MC" tone="muted" onClick={() => setMemory(0)} />
            <Key label="MR" tone="muted" onClick={() => setValue(memory)} />
            <Key label="M+" tone="muted" onClick={() => setMemory(memory + current)} />
            <Key label="M−" tone="muted" onClick={() => setMemory(memory - current)} />
            <Key
              label={degrees ? "DEG" : "RAD"}
              tone="muted"
              onClick={() => setDegrees(!degrees)}
            />

            <Key label="sin" onClick={() => trig(Math.sin, "sin")} />
            <Key label="cos" onClick={() => trig(Math.cos, "cos")} />
            <Key label="tan" onClick={() => trig(Math.tan, "tan")} />
            <Key label="ln" onClick={() => unary(Math.log, "ln")} />
            <Key label="log" onClick={() => unary(Math.log10, "log")} />

            <Key label="x²" onClick={() => unary((n) => n * n, "sqr")} />
            <Key label="√" onClick={() => unary(Math.sqrt, "√")} />
            <Key label="∛" onClick={() => unary(Math.cbrt, "∛")} />
            <Key label="xʸ" tone="navy" onClick={() => chooseOp("xʸ")} />
            <Key label="1/x" onClick={() => unary((n) => 1 / n, "inv")} />

            <Key label="π" onClick={() => setValue(Math.PI)} />
            <Key label="e" onClick={() => setValue(Math.E)} />
            <Key label="n!" onClick={() => unary(factorial, "fact")} />
            <Key label="mod" tone="navy" onClick={() => chooseOp("mod")} />
            <Key label="%" onClick={() => unary((n) => n / 100, "pct")} />

            <Key label="AC" tone="gold" onClick={clearAll} />
            <Key
              label="⌫"
              onClick={() => {
                const next = display.slice(0, -1);
                setDisplay(next === "" || next === "-" ? "0" : next);
              }}
            />
            <Key label="±" onClick={() => setValue(-current)} />
            <Key label="÷" tone="navy" onClick={() => chooseOp("÷")} />
            <Key label="×" tone="navy" onClick={() => chooseOp("×")} />

            <Key label="7" onClick={() => pushDigit("7")} />
            <Key label="8" onClick={() => pushDigit("8")} />
            <Key label="9" onClick={() => pushDigit("9")} />
            <Key label="−" tone="navy" onClick={() => chooseOp("−")} />
            <Key label="+" tone="navy" onClick={() => chooseOp("+")} />

            <Key label="4" onClick={() => pushDigit("4")} />
            <Key label="5" onClick={() => pushDigit("5")} />
            <Key label="6" onClick={() => pushDigit("6")} />
            <Key label="." onClick={() => pushDigit(".")} />
            <Key label="=" tone="gold" tall onClick={equals} />

            <Key label="1" onClick={() => pushDigit("1")} />
            <Key label="2" onClick={() => pushDigit("2")} />
            <Key label="3" onClick={() => pushDigit("3")} />
            <Key label="0" onClick={() => pushDigit("0")} />
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-slate">
          Angles are read in {degrees ? "degrees" : "radians"} — tap the {degrees ? "DEG" : "RAD"}{" "}
          key to switch.
        </p>
      </div>
    </>
  );
}

function factorial(n: number) {
  if (n < 0 || !Number.isInteger(n) || n > 170) return NaN;
  let out = 1;
  for (let i = 2; i <= n; i++) out *= i;
  return out;
}
