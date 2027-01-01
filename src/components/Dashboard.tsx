"use client";

import { useState } from "react";
import { ArrowUpRight, BriefcaseBusiness, Lock, TrendingUp, Unlock } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import DashboardCanvas from "@/components/dashboard/DashboardCanvas";
import MovementSignal from "@/components/MovementSignal";

interface Mover {
  symbol: string;
  name: string;
  price: string;
  change: number;
}

const holdingWinners: Mover[] = [
  { symbol: "MSFT", name: "Microsoft Corporation", price: "$418.47", change: 3.46 },
  { symbol: "VOO", name: "Vanguard S&P 500 ETF", price: "$482.16", change: 6.15 },
  { symbol: "AAPL", name: "Apple Inc.", price: "$190.90", change: 7.20 },
  { symbol: "NESN", name: "Nestlé S.A.", price: "$105.40", change: 13.25 },
];

const holdingLosers: Mover[] = [
  { symbol: "V", name: "Visa Inc.", price: "$276.80", change: -0.48 },
  { symbol: "JNJ", name: "Johnson & Johnson", price: "$156.12", change: -2.18 },
  { symbol: "ENPH", name: "Enphase Energy", price: "$115.70", change: -9.40 },
  { symbol: "PYPL", name: "PayPal Holdings", price: "$63.55", change: -15.25 },
];

const holdingAllocation = [
  { symbol: "AAPL", name: "Apple Inc.", value: 24, color: "#5eead4" },
  { symbol: "VOO", name: "Vanguard S&P 500 ETF", value: 22, color: "#60a5fa" },
  { symbol: "MSFT", name: "Microsoft Corporation", value: 19, color: "#a78bfa" },
  { symbol: "NVDA", name: "NVIDIA Corporation", value: 15, color: "#fbbf24" },
  { symbol: "TSLA", name: "Tesla, Inc.", value: 11, color: "#fb7185" },
  { symbol: "BTC", name: "Bitcoin", value: 9, color: "#c084fc" },
];

function MoversCard({ title, icon: Icon, winners, losers, side }: { title: string; icon: typeof TrendingUp; winners: Mover[]; losers: Mover[]; side: "left" | "right" }) {
  const [locked, setLocked] = useState(false);
  const sortedWinners = [...winners].sort((a, b) => b.change - a.change);
  const sortedLosers = [...losers].sort((a, b) => b.change - a.change);
  const strongestWinner = sortedWinners[0];
  const strongestLoser = sortedLosers[sortedLosers.length - 1];

  return (
    <section onClick={() => setLocked((current) => !current)} className={`group relative overflow-hidden rounded-2xl border border-sky-200/10 bg-slate-900/60 shadow-xl shadow-slate-950/20 backdrop-blur-sm xl:z-10 xl:h-[36rem] xl:w-20 xl:cursor-pointer xl:transition-[width] xl:duration-500 xl:ease-out xl:hover:w-[30rem] ${locked ? "xl:w-[30rem]" : ""} ${side === "right" ? "xl:ml-auto" : ""}`}>
      <div aria-hidden="true" className={`absolute inset-0 hidden flex-col items-center justify-between py-7 xl:flex xl:transition-opacity xl:duration-200 xl:group-hover:pointer-events-none xl:group-hover:opacity-0 ${locked ? "pointer-events-none opacity-0" : ""}`}>
        <Icon size={22} className="text-sky-300" />
        <div className="flex flex-col items-center gap-1.5"><span className="!text-xs font-semibold text-emerald-300">{strongestWinner.symbol}</span><MovementSignal mover={strongestWinner} compact /></div>
        <span className="!text-xs font-semibold tracking-[0.28em] text-slate-500 [writing-mode:vertical-rl]">MOVERS</span>
        <div className="flex flex-col items-center gap-1.5"><MovementSignal mover={strongestLoser} compact /><span className="!text-xs font-semibold text-rose-300">{strongestLoser.symbol}</span></div>
      </div>
      <div className={`p-5 xl:absolute xl:inset-0 xl:overflow-hidden xl:transition-opacity xl:duration-200 xl:group-hover:opacity-100 ${locked ? "opacity-100" : "xl:opacity-0"}`}>
        <div className="mb-5 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-400/10 text-sky-300"><Icon size={20} /></span><div className="min-w-0 flex-1"><h2 className="font-semibold text-slate-100">{title}</h2><p className="text-sm text-slate-400">Today&apos;s movement</p></div><button type="button" aria-label={locked ? `Unlock ${title}` : `Lock ${title} open`} aria-pressed={locked} onClick={(event) => { event.stopPropagation(); setLocked((current) => !current); }} className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-colors ${locked ? "bg-sky-400/20 text-sky-300 hover:bg-sky-400/30" : "text-slate-500 hover:bg-slate-800 hover:text-slate-200"}`}>{locked ? <Lock size={17} /> : <Unlock size={17} />}</button></div>
        <div className="space-y-1">{sortedWinners.map((mover) => <MoverRow key={mover.symbol} mover={mover} />)}<div className="my-3 border-t border-slate-700/70" />{sortedLosers.map((mover) => <MoverRow key={mover.symbol} mover={mover} />)}</div>
      </div>
    </section>
  );
}

function MoverRow({ mover }: { mover: Mover }) {
  return <div onClick={(event) => event.stopPropagation()} className="flex items-center justify-between gap-4 rounded-xl px-2 py-2.5 hover:bg-slate-800/50"><p className="min-w-0 truncate font-medium text-slate-100">{mover.name}</p><div className="flex shrink-0 items-center gap-4 text-right"><p className="text-sm text-slate-300">{mover.price}</p><MovementSignal mover={mover} /></div></div>;
}

export default function Dashboard() {
  const [hoveredHolding, setHoveredHolding] = useState<(typeof holdingAllocation)[number] | null>(null);

  return (
    <main className="min-h-screen bg-[#02182c] text-slate-100">
      <div className="mx-auto w-full max-w-[1800px] px-5 pb-12 pt-6 sm:px-8 lg:px-12">
        <AppHeader />

        <DashboardCanvas>
          <div className="relative xl:order-3 xl:flex xl:justify-end"><MoversCard title="Your holdings" icon={BriefcaseBusiness} winners={holdingWinners} losers={holdingLosers} side="right" /><div aria-hidden="true" data-dashboard-obstacle className="pointer-events-none absolute right-0 top-0 h-full w-full xl:h-[36rem] xl:w-20" /></div>
          <section data-dashboard-obstacle className="order-2 rounded-2xl border border-sky-200/10 bg-slate-900/60 p-7 shadow-xl shadow-slate-950/20 xl:row-span-1"><div><h2 className="font-semibold text-slate-100">Holdings</h2></div><div className="relative mx-auto my-8 h-72 w-72"><svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label="Holdings allocation chart">{(() => { let offset = 0; return holdingAllocation.map((holding) => { const currentOffset = offset; offset += holding.value; return <circle key={holding.symbol} cx="50" cy="50" r="37" fill="none" stroke={holding.color} strokeWidth="20" pathLength="100" strokeDasharray={`${holding.value} ${100 - holding.value}`} strokeDashoffset={-currentOffset} className={`cursor-pointer transition-opacity duration-200 ${hoveredHolding && hoveredHolding.symbol !== holding.symbol ? "opacity-35" : "opacity-100"}`} onMouseEnter={() => setHoveredHolding(holding)} onMouseLeave={() => setHoveredHolding(null)} />; }); })()}</svg><div className="pointer-events-none absolute inset-0 grid place-items-center rounded-full"><div className="grid h-48 w-48 place-items-center rounded-full bg-[#08243d] text-center"><p className="text-2xl font-semibold text-white">$24,860.40</p><p className="mt-2 flex items-center justify-center gap-1 !text-xs font-medium text-emerald-400"><ArrowUpRight size={14} />$438.20 (1.79%)</p></div></div>{hoveredHolding && <div className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-sky-200/20 bg-[#08243d] px-3 py-2 text-center shadow-xl"><p className="whitespace-nowrap !text-xs font-semibold text-white">{hoveredHolding.name}</p><p className="mt-0.5 !text-xs text-sky-300">{hoveredHolding.value}%</p></div>}<div className="mt-2 space-y-3">{holdingAllocation.slice(0, 5).map((holding) => <div key={holding.symbol} className="flex items-center gap-3"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: holding.color }} /><span className="min-w-0 flex-1 truncate !text-sm text-slate-300">{holding.name}</span><span className="!text-sm font-medium text-slate-100">{holding.value}%</span></div>)}</div></div></section>
        </DashboardCanvas>
      </div>
    </main>
  );
}
