import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  loadHostState,
  canRemove,
  loadMe,
  picksLeft,
  saveHostState,
  saveMe,
  type Member,
  type PartyCard,
  type PartyPhase,
  type PartyState,
  type Vote,
} from "@/lib/party";

export type PartyStatus = "connecting" | "live" | "not-found" | "error";

// Messages on the channel:
//   hello  (guest -> host)   "I just arrived, send me the party"
//   state  (host -> all)     full party state (deck, phase, votes)
//   vote   (anyone -> all)   { memberId, key, vote }
//   suggest   (guest -> host)  { member, card }   add a title in the lobby
//   unsuggest (guest -> host)  { memberId, key }  take your own title back out
// The host checks every suggest/unsuggest against the rules in party.ts.
export function useParty(code: string) {
  const [me, setMe] = useState<(Member & { named: boolean }) | null>(null);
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

  // Host only: change the deck in the lobby and tell everyone.
  const hostAdd = useCallback(
    (member: Member, card: PartyCard) => {
      const s = stateRef.current;
      if (!s || !isHostRef.current) return;
      if (picksLeft(s, member.id) <= 0 || s.deck.some((c) => c.key === card.key)) return;
      const next = { ...s, deck: [...s.deck, { ...card, added_by: member }] };
      commit(next);
      broadcast("state", next);
    },
    [commit, broadcast],
  );
  const hostRemove = useCallback(
    (memberId: string, key: string) => {
      const s = stateRef.current;
      const card = s?.deck.find((c) => c.key === key);
      if (!s || !card || !isHostRef.current || !canRemove(s, memberId, card)) return;
      const next = { ...s, deck: s.deck.filter((c) => c.key !== key) };
      commit(next);
      broadcast("state", next);
    },
    [commit, broadcast],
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
      .on("broadcast", { event: "suggest" }, ({ payload }) => {
        const { member, card } = payload as { member: Member; card: PartyCard };
        hostAdd(member, card);
      })
      .on("broadcast", { event: "unsuggest" }, ({ payload }) => {
        const { memberId, key } = payload as { memberId: string; key: string };
        hostRemove(memberId, key);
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

  // Add a title to the deck: the host does it directly, guests ask the host.
  const addCard = useCallback(
    (card: PartyCard) => {
      if (!me) return;
      const member = { id: me.id, name: me.name };
      if (isHostRef.current) hostAdd(member, card);
      else broadcast("suggest", { member, card });
    },
    [me, hostAdd, broadcast],
  );
  const removeCard = useCallback(
    (key: string) => {
      if (!me) return;
      if (isHostRef.current) hostRemove(me.id, key);
      else broadcast("unsuggest", { memberId: me.id, key });
    },
    [me, hostRemove, broadcast],
  );
  const setPicksPerGuest = useCallback(
    (n: number) => {
      const s = stateRef.current;
      if (!s || !isHostRef.current) return;
      const next = { ...s, picksPerGuest: n };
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
    addCard,
    removeCard,
    setPicksPerGuest,
    start: () => setPhase("swiping"),
    finish: () => setPhase("results"),
  };
}
