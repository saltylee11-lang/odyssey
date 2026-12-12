"use client";

import { useState, useEffect, useCallback } from "react";

interface Reminder {
  time: string;
  enabled: boolean;
}

export function useReminder() {
  const [reminder, setReminder] = useState<Reminder | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>("default");

  useEffect(() => {
    function hydrate() {
      if ("Notification" in window) setPermission(Notification.permission);
      try {
        const saved = localStorage.getItem("odyssey_reminder");
        setReminder(saved ? JSON.parse(saved) : null);
      } catch { setReminder(null); }
    }
    hydrate();
    window.addEventListener("storage", hydrate);
    return () => window.removeEventListener("storage", hydrate);
  }, []);

  const requestPermission = useCallback(async () => {
    if (!("Notification" in window)) return false;
    const result = await Notification.requestPermission();
    setPermission(result);
    return result === "granted";
  }, []);

  const saveReminder = useCallback(async (time: string, enabled: boolean) => {
    if (enabled && permission !== "granted") {
      const granted = await requestPermission();
      if (!granted) return false;
    }

    const r: Reminder = { time, enabled };
    localStorage.setItem("odyssey_reminder", JSON.stringify(r));
    setReminder(r);


    return true;
  }, [permission, requestPermission]);

  const deleteReminder = useCallback(() => {
    localStorage.removeItem("odyssey_reminder");
    setReminder(null);
  }, []);

  // Check every minute if it's time to notify
  useEffect(() => {
    if (!reminder?.enabled || !("Notification" in window)) return;

    const interval = setInterval(() => {
      const now = new Date();
      const [h, m] = reminder.time.split(":").map(Number);
      if (now.getHours() === h && now.getMinutes() === m) {
        const today = new Date().toDateString();
        const lastSent = localStorage.getItem("odyssey_reminder_last_sent");
        if (lastSent !== today && Notification.permission === "granted") {
          new Notification("奥德赛", {
            body: "此刻，你在想什么？",
            icon: "/favicon.ico",
          });
          localStorage.setItem("odyssey_reminder_last_sent", today);
        }
      }
    }, 60_000);

    return () => clearInterval(interval);
  }, [reminder]);

  return { reminder, permission, saveReminder, deleteReminder, requestPermission };
}
