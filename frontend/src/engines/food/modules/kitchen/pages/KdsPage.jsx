import { useState } from "react";
import { Link } from "react-router-dom";
import { ErrorText, Spinner } from "../../../../../shared/ui/index.jsx";
import { bridge } from "../../../../../shared/bridge/bridge.js";
import { printDocument } from "../../../../../shared/utils/printDocument.js";
import { KDSLayout } from "../../../../../layouts/KDSLayout.jsx";
import { useFoodSettings } from "../../settings/hooks/useFoodSettings.js";
import { kitchenApi } from "../api/kitchen.api.js";
import {
  useKitchenMutation,
  useNewTicketChime,
  useStations,
  useTick,
  useTickets,
} from "../hooks/useKitchen.js";
import { TicketCard } from "../components/TicketCard.jsx";
import { AllDayPanel } from "../components/AllDayPanel.jsx";
import { RemakeModal } from "../components/RemakeModal.jsx";
import { RecipeModal } from "../components/RecipeModal.jsx";
import { useAuth } from "../../../../../shared/auth/AuthContext.jsx";

const COLUMNS = [
  ["New", ["NEW", "ACCEPTED"], "bg-sky-400"],
  ["Preparing", ["IN_PROGRESS"], "bg-amber-400"],
  ["Ready", ["READY"], "bg-emerald-400"],
];

const pill = (active) =>
  `rounded-md px-3 py-1 text-sm font-medium transition-colors ${active ? "bg-white text-slate-900 shadow-sm dark:shadow-none" : "text-slate-600 hover:bg-slate-300/60 dark:text-slate-200 dark:hover:bg-slate-700"}`;

/** Kitchen display: per-station board with colour timers, item bumping, rush, recall, print, all-day counts and sound. */
export function KdsPage() {
  const [stationId, setStationId] = useState(
    () => localStorage.getItem("abacco.kds.station") || "",
  );
  const [view, setView] = useState("active");
  const [showAllDay, setShowAllDay] = useState(false);
  const settings = useFoodSettings();
  const stations = useStations();
  const tickets = useTickets({ stationId: stationId || undefined, view });
  const drift = useTick(tickets.dataUpdatedAt);
  const kds = settings.data?.kds || {
    soundAlerts: true,
    warnPercent: 75,
    bumpToServed: false,
  };
  useNewTicketChime(view === "active" ? tickets.data : null, kds.soundAlerts);
  const status = useKitchenMutation(kitchenApi.setStatus);
  const item = useKitchenMutation(kitchenApi.setItemStatus);
  const rush = useKitchenMutation(kitchenApi.setPriority);
  const [printError, setPrintError] = useState(null);
  const { can, hasModule } = useAuth();
  const [remakeOf, setRemakeOf] = useState(null);
  const [recipeOf, setRecipeOf] = useState(null);
  const remake = useKitchenMutation(kitchenApi.remake, { onSuccess: () => setRemakeOf(null) });
  const pickStation = (id) => {
    setStationId(id);
    localStorage.setItem("abacco.kds.station", id);
  };
  const onStatus = (t, s) =>
    status.mutate(
      { id: t.id, status: s },
      {
        onSuccess: () => {
          if (s === "READY" && kds.bumpToServed)
            status.mutate({ id: t.id, status: "SERVED" });
        },
      },
    );
  const print = async (t) => {
    setPrintError(null);
    try {
      const doc = await kitchenApi.print(t.id);
      if (bridge.isPaired())
        await bridge.printKitchen({
          ...t,
          items: t.items
            .filter((i) => i.status !== "CANCELLED")
            .map((i) => ({ ...i, quantity: Number(i.quantity) })),
        });
      else printDocument(doc.document, t.number);
    } catch (e) {
      setPrintError(e);
    }
  };
  const props = {
    drift,
    warnPercent: kds.warnPercent,
    onStatus,
    onItem: (t, i) =>
      item.mutate({
        id: t.id,
        itemId: i.id,
        status: i.status === "READY" ? "IN_PROGRESS" : "READY",
      }),
    onRush: (t) =>
      rush.mutate({
        id: t.id,
        priority: t.priority === "RUSH" ? "NORMAL" : "RUSH",
      }),
    onPrint: print,
    onRecall: (t) => status.mutate({ id: t.id, status: "IN_PROGRESS" }),
    // Remake (wrong or spilled drink) and recipe on screen: barista / kitchen staff.
    onRemake: can("food.kds.update") ? (t) => setRemakeOf(t) : undefined,
    onRecipe: hasModule("recipes") ? (t) => setRecipeOf(t) : undefined,
  };
  const live = (stations.data || []).filter(
    (s) => s.isActive && s.kind !== "expo",
  );
  const late = (tickets.data || []).filter((t) => t.late).length;

  return (
    <KDSLayout
      title="Kitchen display"
      actions={
        <>
          <select
            aria-label="Station"
            className="rounded-lg bg-white px-2 py-1.5 text-sm ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-0"
            value={stationId}
            onChange={(e) => pickStation(e.target.value)}
          >
            <option value="">All stations</option>
            {live.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <div className="flex gap-0.5 rounded-lg bg-slate-200 p-0.5 dark:bg-slate-800">
            {[
              ["active", "Live"],
              ["history", "Recall (12 h)"],
            ].map(([k, l]) => (
              <button
                key={k}
                className={pill(view === k)}
                onClick={() => setView(k)}
              >
                {l}
              </button>
            ))}
          </div>
          <button
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${showAllDay ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"}`}
            onClick={() => setShowAllDay(!showAllDay)}
          >
            All day
          </button>
          <Link
            className="rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
            to="/kitchen/expo"
          >
            Expo
          </Link>
          {late > 0 && (
            <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-sm font-semibold text-white">
              {late} late
            </span>
          )}
        </>
      }
    >
      <ErrorText
        error={
          tickets.error ||
          status.error ||
          item.error ||
          rush.error ||
          printError
        }
      />
      {tickets.isLoading ? (
        <Spinner />
      ) : (
        <div
          className={`grid gap-3 ${showAllDay ? "lg:grid-cols-[1fr_240px]" : ""}`}
        >
          {view === "history" ? (
            <div className="grid grid-cols-1 content-start gap-2 md:grid-cols-2 xl:grid-cols-4">
              {(tickets.data || []).map((t) => (
                <TicketCard key={t.id} ticket={t} history {...props} />
              ))}
              {!tickets.data?.length && (
                <p className="text-slate-500 dark:text-slate-400">
                  No bumped tickets in the last 12 hours.
                </p>
              )}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {COLUMNS.map(([label, statuses, dot]) => {
                const col = (tickets.data || []).filter((t) =>
                  statuses.includes(t.status),
                );
                return (
                  <section
                    key={label}
                    className="min-h-[60vh] rounded-xl bg-slate-200/70 p-2 dark:bg-slate-950/40"
                  >
                    <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-semibold">
                      <span className={`h-2 w-2 rounded-full ${dot}`} />
                      {label}
                      <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {col.length}
                      </span>
                    </h2>
                    <div className="grid grid-cols-1 content-start items-start gap-1.5 2xl:grid-cols-2">
                      {col.map((t) => (
                        <TicketCard key={t.id} ticket={t} {...props} />
                      ))}
                      {!col.length && (
                        <p className="px-1 py-6 text-center text-sm text-slate-500 2xl:col-span-2">
                          No tickets
                        </p>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
          {showAllDay && <AllDayPanel stationId={stationId || undefined} />}
        </div>
      )}
      {remakeOf && (
        <RemakeModal
          ticket={remakeOf}
          busy={remake.isPending}
          error={remake.error}
          onClose={() => setRemakeOf(null)}
          onSubmit={(body) => remake.mutate({ id: remakeOf.id, ...body })}
        />
      )}
      {recipeOf && <RecipeModal ticket={recipeOf} onClose={() => setRecipeOf(null)} />}
    </KDSLayout>
  );
}
