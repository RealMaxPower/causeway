"use client";

import { Suspense, useEffect, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRegime } from "@/components/providers/RegimeProvider";
import { readSharedRegimeLocation, withoutSharedRegime } from "@/lib/regime-scenarios";
import { ScenarioEvidence } from "./ScenarioEvidence";
import { playbookScenarioHref } from "@/lib/playbook-scenario";
import styles from "./regime-url-ingest.module.css";

/** Shared URLs preview independently of the saved Lab, including back/forward navigation. */
export function RegimeUrlIngest() {
  return <Suspense fallback={null}><SharedRegimeBanner /></Suspense>;
}

function SharedRegimeBanner() {
  const regime = useRegime();
  const params = useSearchParams();
  const query = shareFields(params.toString());
  const hash = useSyncExternalStore(subscribeToLocation, readHash, () => "");
  const fragment = shareFields(hash.slice(1));
  const shared = useMemo(() => readSharedRegimeLocation(query, fragment), [query, fragment]);
  const ready = regime?.ready;
  const previewShared = regime?.previewShared;
  useEffect(() => {
    if (!ready || !previewShared) return;
    previewShared(shared === "invalid" ? null : shared);
  }, [shared, ready, previewShared]);

  if (!regime || !ready) return null;
  function settle(adopt: boolean) {
    if (adopt) {
      if (!regime?.adoptShared()) return;
    } else regime?.previewShared(null);
    window.history.replaceState(null, "", withoutSharedRegime(window.location.href));
    window.dispatchEvent(new Event("hashchange"));
  }

  return <>
    {regime.storageStatus !== "available" && <div className={styles.banner} role="status">
      <span className={styles.bannerName}>{regime.storageStatus === "unavailable"
        ? "Browser storage is unavailable. Unsaved Lab changes last only this session; share or export to keep a copy."
        : "Some saved Lab data could not be read. Valid pinned scenarios were kept; the saved data has not been overwritten."}</span>
    </div>}
    <ScenarioEvidence snapshot={regime} />
    <Link href={playbookScenarioHref(regime)} className={styles.action}>Review this scenario in Playbook →</Link>
    {shared === "invalid" ? <div className={styles.banner} role="alert">
      <span className={styles.bannerName}>This shared scenario is invalid. Your saved Lab has not changed.</span>
      <button type="button" className={styles.action} onClick={() => settle(false)}>Dismiss invalid share</button>
    </div> : shared && <div className={styles.banner} role="status">
      <div className={styles.bannerName}>
        <span className={styles.bannerLabel}>Shared scenario preview</span>
        <div>{shared.name}</div>
        <div>Your saved regime stays unchanged until you choose to use this scenario. Pinning remains a separate action.</div>
      </div>
      <button type="button" className={styles.action} onClick={() => settle(true)}>Use shared scenario</button>
      <button type="button" className={styles.action} onClick={() => settle(false)}>Keep my Lab</button>
    </div>}
  </>;
}

function readHash() { return window.location.hash; }
function shareFields(search: string): string {
  const source = new URLSearchParams(search);
  const selected = new URLSearchParams();
  for (const key of ["regime", "name", "evidence"]) {
    for (const value of source.getAll(key)) selected.append(key, value);
  }
  return selected.toString();
}
function subscribeToLocation(notify: () => void) {
  window.addEventListener("hashchange", notify);
  window.addEventListener("popstate", notify);
  return () => {
    window.removeEventListener("hashchange", notify);
    window.removeEventListener("popstate", notify);
  };
}
