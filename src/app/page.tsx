"use client";

import { useState, useRef, useEffect, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient, signIn } from "@/lib/auth/client";
import Link from "next/link";
import Image from "next/image";
import { shanghaiDate } from "@/lib/birthdate";
import dynamic from "next/dynamic";
import type { BirthdayCalendar } from "@/lib/calendar/lunar";
import { beginRegistration, readBinding, setBinding } from "@/lib/trial-binding";
import { saveTrialBirthday, saveTrialSetting, trialProfile } from "@/lib/trial-journal";


const BirthdayField = dynamic(() => import("@/components/BirthdayField").then(m => m.BirthdayField));

export default function Home() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const supabase = createClient();

  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");

  // Login fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);

  // Register fields
  const [name, setName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [birthdayCalendar, setBirthdayCalendar] = useState<BirthdayCalendar>("solar");
  const [birthdate, setBirthdate] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasLocalData, setHasLocalData] = useState(false);

  const [synced, setSynced] = useState(false);
  const [hasTrial, setHasTrial] = useState(false);
  const [waitingEmail, setWaitingEmail] = useState("");
  const [trialName, setTrialName] = useState("");
  useEffect(() => {
    function loadLocal() {
      try {
        const params = new URLSearchParams(window.location.search);
        const legacyUser = localStorage.getItem("odyssey_user");
        if (legacyUser && localStorage.getItem("odyssey_entries")) setHasLocalData(true);
        const action = params.get("error") === "auth_failed" ? "login" : params.get("trial");
        const binding = readBinding();
        if (localStorage.getItem("odyssey:trial:start")) {
          const profile = trialProfile();
          if (!binding || binding.phase === "waiting") {
            setHasTrial(true);
            setTrialName(profile.hasBirthday ? profile.name.trim() : "");
            setName(profile.name); setBirthdate(profile.hasBirthday ? profile.birthdate : ""); setBirthdayCalendar(profile.birthdayCalendar);
          }
        }
        if (binding) {
          setSynced(binding.phase !== "waiting");
          if (binding.phase !== "done") { setEmail(binding.email); setRegEmail(binding.email); }
          if (binding.phase === "waiting") setWaitingEmail(binding.email);
        }
        if (action === "register" || action === "login") {
          setMode(binding || action === "login" ? "login" : "register");
          if (binding?.phase === "waiting") setNotice("邮箱确认后，在这个浏览器登录即可同步。");
          if (params.get("error") === "auth_failed") setNotice("请用注册邮箱登录。在原来的试用浏览器登录后，日记会自动同步。");
          dialog.current?.showModal();
        }
      } catch { /* Ordinary account login is available with local storage disabled. */ }
    }
    loadLocal();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) router.replace("/dashboard");
    }).catch(() => { /* Local writing remains available when account checks fail. */ });
  }, [router, supabase]);



  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { data: signInData, error: authErr } = await signIn(email, password, remember);

    if (authErr) {
      setError(authErr.message);
      setLoading(false);
      return;
    }

    if (!signInData.session) {
      setError("登录失败：未能创建会话");
      setLoading(false);
      return;
    }

    await migrateIfNeeded(signInData.user?.email);
    window.location.replace("/dashboard");
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError("");

    if (!name.trim() || !regEmail.trim() || !regPassword || !birthdate) {
      setError("请填写所有字段");
      return;
    }

    const birth = new Date(birthdate);
    if (isNaN(birth.getTime()) || birthdate > shanghaiDate()) {
      setError(birthdate > shanghaiDate() ? "出生日期不能是未来" : "出生日期无效");
      return;
    }

    setLoading(true);

    if (hasTrial) {
      const {data:ready,error:checkError}=await supabase.rpc("trial_registration_ready");
      if (checkError || ready !== true) {
        setError("暂时无法连接试用同步服务。你的记录仍在本地，可以继续试用，稍后再注册。");
        setLoading(false);
        return;
      }
    }
    if (hasTrial && !trialName) {
      const local=trialProfile();
      const result=await saveTrialBirthday(birthdate,local.hasBirthday ? local.birthdate : '',birthdayCalendar,local.birthdayCalendar);
      if (result.error) throw Error(result.error);
      saveTrialSetting("name",name.trim());
    }
    const prior = hasTrial ? readBinding() : null;
    const binding = hasTrial ? beginRegistration(regEmail) : null;
    const trial = binding ? trialProfile() : null;
    const { data: signUpData, error: authErr } = await supabase.auth.signUp({
      email: regEmail.trim(),
      password: regPassword,
      options: {
        emailRedirectTo: window.location.origin + "/api/auth/callback",
        data: trial && binding ? {
          name:trial.name, birthdate:trial.birthdate, birthday_calendar:trial.birthdayCalendar,
          odyssey_trial_source:binding.source, atlas_display:trial.atlasDisplay,
        } : { name: name.trim(), birthdate, birthday_calendar: birthdayCalendar },
      },
    });

    if (authErr || (signUpData.user?.identities?.length === 0 && !signUpData.session)) {
      if (binding && !prior && (!authErr || (authErr.status && authErr.status < 500)) && readBinding()?.source === binding.source) setBinding(null);
      setError(authErr?.message ?? "未能创建新账号。请核对注册邮箱，试用记录仍保存在本机。");
      setLoading(false);
      return;
    }

    // If email confirmation is required, show message instead of redirecting
    if (!signUpData.session) {
      if (binding) setWaitingEmail(binding.email);
      setEmail(regEmail);
      setNotice(binding ? "确认邮件已发出。验证邮箱后，在这个浏览器登录，试用日记会自动同步。" : "确认邮件已发出。打开邮件完成确认后，用这个邮箱登录。");
      setMode("login");
      setLoading(false);
      return;
    }

    await migrateIfNeeded(signUpData.user?.email);
    window.location.replace("/dashboard");
  }

  async function migrateIfNeeded(email?: string) {
    if (!hasLocalData) return;
    try {
      const localUser = localStorage.getItem("odyssey_user");
      const localEntries = localStorage.getItem("odyssey_entries");
      if (!localUser || !localEntries) return;
      const { importLocalData } = await import("@/actions/migration");
      const legacy = JSON.parse(localUser), entries = JSON.parse(localEntries);
      if (!email || legacy.email?.trim().toLowerCase() !== email.toLowerCase()) return;
      const {imported} = await importLocalData(legacy, entries);
      if (imported !== entries.length) return;
      localStorage.removeItem("odyssey_user");
      localStorage.removeItem("odyssey_entries");
      setHasLocalData(false);
    } catch {
      // silent fail, user can retry from settings
    }
  }

  function openAccount(nextMode: "login" | "register") {
    setMode(nextMode);
    setError("");
    setNotice("");
    dialog.current?.showModal();
  }

  const registering = mode === "register";
  const latestBirthday = shanghaiDate();

  return (
    <main className="night-sea">
      <div className="sea-art">
        <Image src="/moonlit-sea.webp" alt="海天交界处，一叶小舟停在月光的倒影旁。" fill sizes="100vw" preload unoptimized className="sea-image" />
      </div>
      <section className="sea-entry">
        <h1 lang="en">Odyssey</h1>
        <p className="cover-verse">飘风不终朝　骤雨不终日</p>
        <div className="cover-actions" role="group" aria-label="进入日记本">
          <button type="button" onClick={() => openAccount("login")}>{waitingEmail ? "登录并同步" : "账号登录"}</button>
          {!synced && !waitingEmail && <button type="button" onClick={() => openAccount("register")}>
            {trialName ? "注册并同步" : "注册账号"}
          </button>}
        </div>
        {!synced && <Link className="cover-trial" href="/trial/dashboard">
          {trialName ? "继续本机日记" : "免注册试写"}
        </Link>}
      </section>
      <dialog ref={dialog} className="auth-dialog" aria-labelledby="auth-title" onClose={() => setRemember(false)}>
        <button className="dialog-close" type="button" aria-label="关闭登录窗口" onClick={() => dialog.current?.close()}>×</button>
        <section className="auth-panel">
          <div className="auth-form-wrap">
            <h2 id="auth-title">{registering ? (trialName ? "留下这本日记" : "写下第一页") : "登录日记本"}</h2>
            <p className="auth-intro">{registering ? (trialName ? trialName + "，注册后，你的试用记录会自动同步到新账号。" : "从今天起，把你的所思所想留在这里。") : "用注册邮箱登录，继续上一次的记录。"}</p>
            <div className="auth-switch" aria-label="账户操作">
              {(["login", "register"] as const).map((tab) => (
                <button key={tab} type="button" disabled={loading} aria-pressed={mode === tab} onClick={() => {
                  setMode(tab); setError(""); setNotice("");
                }}>{tab === "login" ? "登录" : "注册"}</button>
              ))}
            </div>
            {hasLocalData && <p className="form-note">发现旧版的本地记录，登录后将导入。</p>}
            {waitingEmail && <p className="form-note">本次同步邮箱为 {waitingEmail}。 <button type="button" disabled={loading} onClick={() => {
              if (readBinding()?.phase !== "waiting" || !window.confirm("改用其他邮箱注册？本地日记会保留，并等待与新邮箱同步。")) return;
              setBinding(null); setWaitingEmail(""); setRegEmail(""); setEmail(""); setMode("register"); setError(""); setNotice("");
            }}>更换邮箱</button></p>}
            {notice && <p className="form-note" role="status">{notice}</p>}
            <form key={mode} onSubmit={async (event) => {
              try { await (registering ? handleRegister(event) : handleLogin(event)); }
              catch (error) { setError(error instanceof Error ? error.message : "连接失败，请稍后再试。"); setLoading(false); }
            }}>
              {registering && !trialName && <label>怎么称呼你<input autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} required /></label>}
              <label>邮箱<input type="email" autoComplete="email" placeholder="you@example.com" value={registering ? regEmail : email}
                onChange={(e) => (registering ? setRegEmail : setEmail)(e.target.value)} required /></label>
              <label>密码<input type="password" autoComplete={registering ? "new-password" : "current-password"} placeholder={registering ? "至少 6 位" : "输入你的密码"} minLength={registering ? 6 : undefined}
                value={registering ? regPassword : password} onChange={(e) => (registering ? setRegPassword : setPassword)(e.target.value)} required /></label>
              {!registering && <label className="remember-login">
                <input type="checkbox" checked={remember} disabled={loading}
                  onChange={event => setRemember(event.currentTarget.checked)} />
                <span>记住登录状态</span>
              </label>}
              {registering && !trialName && <div><BirthdayField value={birthdate} today={latestBirthday} calendar={birthdayCalendar}
                busy={loading} onCalendar={setBirthdayCalendar} onChange={setBirthdate} /></div>}
              {error && <p className="form-error" role="alert">{error === "Invalid login credentials" ? "邮箱或密码不正确，请再试一次。" : error}</p>}
              <button type="submit" disabled={loading} className="ink-button">{loading ? "连接中…" : registering ? (trialName ? "注册并同步" : "创建日记本") : "登录日记本"}<span aria-hidden="true">→</span></button>
            </form>
            {!synced && <div className="trial-invite"><Link href="/trial/dashboard" prefetch={false}>{trialName ? "继续本机日记" : "免注册试写"} <span aria-hidden="true">→</span></Link><small>试用记录只保存在当前浏览器。</small></div>}
          </div>
        </section>
      </dialog>
    </main>
  );
}
