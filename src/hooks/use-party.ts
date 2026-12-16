import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  loadHostState,
  loadMe,
  saveHostState,
  saveMe,
  type Member,
  type PartyPhase,
  type PartyState,
  type Vote,
} from "@/lib/party";

export type PartyStatus = "connecting" | "live" | "not-found" | "error";

// Messages on the channel:
//   hello  (guest -> host)   "I just arrived, send me the party"
//   state  (host -> all)     full party state (deck, phase, votes)
//   vote   (anyone -> all)   { memberId, key, vote }
export function useParty(code: string) {
  const [me, setMe] = useState<(Member & { named: boolean }) | null>(null);
  // Channel callbacks are set up once; this ref lets them see my latest name.
  const [state, setState] = useState<PartyState | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [status, setStatus] = useState<PartyStatus>("connecting");
  const [joined, setJoined] = useState(false);
  const isHostRef = useRef(false);
  const stateRef = useRef<PartyState | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const subscribedRef = useRef(false);

  // Keep a ref in sync so channel callbacks always see the latest state.
  const commit = useCallback(
    (next: PartyState | null) => {
      stateRef.current = next;
      setState(next);
      if (next && isHostRef.current) saveHostState(code, next);
    },
    [code],
  );

  // Who am I, and am I the host? (browser-only, so in an effect)
  useEffect(() => {
    const m = loadMe();
    const hosted = loadHostState(code);
    isHostRef.current = !!hosted && hosted.hostId === m.id;
    setMe(m);
    if (isHostRef.current && hosted) {
      commit(hosted);
      setJoined(true); // the host is always in their own party
    }
  }, [code, commit]);

  const broadcast = useCallback((event: string, payload: unknown) => {
    void channelRef.current?.send({ type: "broadcast", event, payload });
  }, []);

  const applyVote = useCallback(
    (memberId: string, key: string, vote: Vote) => {
      const s = stateRef.current;
      if (!s) return;
      commit({ ...s, votes: { ...s.votes, [memberId]: { ...s.votes[memberId], [key]: vote } } });
    },
    [commit],
  );

  // Connect to the party channel.
  useEffect(() => {
    if (!me) return;
    const channel = supabase.channel(`party:${code}`, {
      config: { broadcast: { self: false }, presence: { key: me.id } },
    });
    channelRef.current = channel;

    channel
      .on("presence", { event: "sync" }, () => {
        const ps = channel.presenceState<Member>();
        setMembers(
          Object.values(ps).map((arr) => ({
            id: arr[0].id,
            name: arr[0].name,
          })),
        );
      })
      .on("broadcast", { event: "hello" }, () => {
        if (isHostRef.current && stateRef.current) broadcast("state", stateRef.current);
      })
      .on("broadcast", { event: "state" }, ({ payload }) => {
        if (isHostRef.current) return;
        const incoming = payload as PartyState;
        // Keep my own latest votes if the host's copy is a moment behind.
        const mine = stateRef.current?.votes[me.id];
        commit(
          mine
            ? {
                ...incoming,
                votes: { ...incoming.votes, [me.id]: { ...incoming.votes[me.id], ...mine } },
              }
            : incoming,
        );
        setStatus("live");
      })
      .on("broadcast", { event: "vote" }, ({ payload }) => {
        const { memberId, key, vote } = payload as { memberId: string; key: string; vote: Vote };
        applyVote(memberId, key, vote);
      })
      .subscribe((st) => {
        if (st === "SUBSCRIBED") {
          subscribedRef.current = true;
          if (isHostRef.current) {
            setStatus("live");
            // Presence (your name in the room) is sent by the effect below once you've named yourself.
          } else {
            broadcast("hello", {});
          }
        } else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT") {
          setStatus("error");
        }
      });

    return () => {
      subscribedRef.current = false;
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, me?.id]);

  // Guests: keep asking for the party until the host answers; give up politely.
  useEffect(() => {
    if (!me || isHostRef.current || state) return;
    const ask = setInterval(() => subscribedRef.current && broadcast("hello", {}), 2500);
    const giveUp = setTimeout(
      () => setStatus((s) => (s === "connecting" ? "not-found" : s)),
      12000,
    );
    return () => {
      clearInterval(ask);
      clearTimeout(giveUp);
    };
  }, [me, state, broadcast]);

  // ---- actions ----

  const join = useCallback(
    (name: string) => {
      if (!me) return;
      const next = { ...me, name: name.trim().slice(0, 20) || "Guest", named: true };
      saveMe(next);
      setMe(next);
      setJoined(true);
    },
    [me],
  );

  // Show up in the room under your name. Re-sent if the name or connection changes,
  // so a name typed while the channel was still connecting isn't lost.
  useEffect(() => {
    if (!me?.named || !joined || status !== "live" || !subscribedRef.current) return;
    void channelRef.current?.track({ id: me.id, name: me.name });
  }, [me?.id, me?.name, me?.named, joined, status]);

  const vote = useCallback(
    (key: string, v: Vote) => {
      if (!me) return;
      applyVote(me.id, key, v);
      broadcast("vote", { memberId: me.id, key, vote: v });
    },
    [me, applyVote, broadcast],
  );

  const setPhase = useCallback(
    (phase: PartyPhase) => {
      const s = stateRef.current;
      if (!s || !isHostRef.current) return;
      const next = { ...s, phase };
      commit(next);
      broadcast("state", next);
    },
    [commit, broadcast],
  );

  const host = useMemo(
    () => members.find((m) => m.id === state?.hostId) ?? null,
    [members, state?.hostId],
  );

  return {
    me,
    state,
    members,
    status,
    joined,
    isHost: isHostRef.current,
    hostOnline: !!host,
    join,
    vote,
    start: () => setPhase("swiping"),
    finish: () => setPhase("results"),
  };
}
