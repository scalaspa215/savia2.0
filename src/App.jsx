import { useState, useEffect, useCallback, useRef } from "react";

// ============================================================
// SavIA - Motor de Riesgo Inteligente para Microcréditos P2P
// Empresa: Scala | Ley Fintech Chile (Ley 21.521)
// TMC regulada por CMF Chile
// ============================================================

const BRAND = {
  red: "#E23B2F",
  dark: "#2D2D2D",
  cream: "#F5F1EC",
  white: "#FFFFFF",
  green: "#22C55E",
  yellow: "#F59E0B",
  blue: "#3B82F6",
  gray100: "#F7F7F7",
  gray200: "#E5E5E5",
  gray300: "#D4D4D4",
  gray500: "#737373",
  gray700: "#404040",
  gray900: "#171717",
};

// TMC Chile: Para operaciones < 200 UF, la TMC mensual no reajustable ronda ~3.16% mensual (varía según certificado CMF)
// Usamos una referencia conservadora acorde a la normativa
const TMC_MENSUAL_REF = 3.16; // % mensual referencial
const COMISION_SCALA = 2.5; // % de comisión que cobra Scala sobre el monto total devuelto

// ============================================================
// SCORING ENGINE - Motor de Riesgo SavIA
// ============================================================
const SavIAEngine = {
  // Pesos del modelo de scoring
  weights: {
    identidad: 0.15,
    serviciosBasicos: 0.20,
    comportamientoFinanciero: 0.25,
    estabilidadLaboral: 0.15,
    redSocial: 0.10,
    historialPlataforma: 0.15,
  },

  calcularScore(datos) {
    let score = 0;
    const detalles = {};

    // 1. IDENTIDAD Y VERIFICACIÓN (15%)
    let identidadScore = 0;
    if (datos.rutVerificado) identidadScore += 30;
    if (datos.biometricaFacial) identidadScore += 25;
    if (datos.carnetVerificado) identidadScore += 25;
    if (datos.direccionVerificada) identidadScore += 20;
    detalles.identidad = Math.min(identidadScore, 100);
    score += detalles.identidad * this.weights.identidad;

    // 2. SERVICIOS BÁSICOS (20%)
    let serviciosScore = 0;
    if (datos.pagosLuz >= 6) serviciosScore += 25;
    else if (datos.pagosLuz >= 3) serviciosScore += 15;
    if (datos.pagosAgua >= 6) serviciosScore += 25;
    else if (datos.pagosAgua >= 3) serviciosScore += 15;
    if (datos.pagosInternet >= 6) serviciosScore += 25;
    else if (datos.pagosInternet >= 3) serviciosScore += 15;
    if (datos.pagosGas >= 6) serviciosScore += 25;
    else if (datos.pagosGas >= 3) serviciosScore += 15;
    detalles.serviciosBasicos = Math.min(serviciosScore, 100);
    score += detalles.serviciosBasicos * this.weights.serviciosBasicos;

    // 3. COMPORTAMIENTO FINANCIERO (25%)
    let finScore = 0;
    if (datos.comprasMensualesPromedio > 0) {
      const ratio = datos.ingresosMensuales / datos.comprasMensualesPromedio;
      if (ratio >= 2) finScore += 35;
      else if (ratio >= 1.5) finScore += 25;
      else if (ratio >= 1.2) finScore += 15;
    }
    if (datos.cuentaBancaria) finScore += 20;
    if (datos.antiguedadCuenta >= 24) finScore += 25;
    else if (datos.antiguedadCuenta >= 12) finScore += 15;
    if (!datos.morosidadActual) finScore += 20;
    else finScore -= 30;
    detalles.comportamientoFinanciero = Math.max(0, Math.min(finScore, 100));
    score += detalles.comportamientoFinanciero * this.weights.comportamientoFinanciero;

    // 4. ESTABILIDAD LABORAL (15%)
    let laboralScore = 0;
    if (datos.tipoEmpleo === "dependiente") laboralScore += 30;
    else if (datos.tipoEmpleo === "independiente") laboralScore += 20;
    else if (datos.tipoEmpleo === "informal") laboralScore += 5;
    if (datos.antiguedadLaboral >= 24) laboralScore += 35;
    else if (datos.antiguedadLaboral >= 12) laboralScore += 25;
    else if (datos.antiguedadLaboral >= 6) laboralScore += 15;
    if (datos.contratoTrabajo) laboralScore += 20;
    if (datos.cotizacionesAlDia) laboralScore += 15;
    detalles.estabilidadLaboral = Math.min(laboralScore, 100);
    score += detalles.estabilidadLaboral * this.weights.estabilidadLaboral;

    // 5. RED SOCIAL / REFERENCIAS (10%)
    let redScore = 0;
    if (datos.referenciasVerificadas >= 3) redScore += 50;
    else if (datos.referenciasVerificadas >= 2) redScore += 35;
    else if (datos.referenciasVerificadas >= 1) redScore += 20;
    if (datos.comunidad) redScore += 30;
    if (datos.redesSociales) redScore += 20;
    detalles.redSocial = Math.min(redScore, 100);
    score += detalles.redSocial * this.weights.redSocial;

    // 6. HISTORIAL EN PLATAFORMA (15%)
    let historialScore = 50; // Base para nuevos usuarios
    if (datos.prestamosAnteriores > 0) {
      const tasaPago = datos.prestamosRepagados / datos.prestamosAnteriores;
      historialScore = tasaPago * 100;
      if (datos.pagosATiempo) historialScore += 20;
    }
    detalles.historialPlataforma = Math.min(historialScore, 100);
    score += detalles.historialPlataforma * this.weights.historialPlataforma;

    const scoreTotal = Math.round(Math.min(score, 100));

    return {
      score: scoreTotal,
      nivel: scoreTotal >= 80 ? "A" : scoreTotal >= 65 ? "B" : scoreTotal >= 50 ? "C" : scoreTotal >= 35 ? "D" : "E",
      color: scoreTotal >= 80 ? BRAND.green : scoreTotal >= 65 ? "#4ADE80" : scoreTotal >= 50 ? BRAND.yellow : scoreTotal >= 35 ? "#F97316" : BRAND.red,
      aprobado: scoreTotal >= 45,
      tasaInteres: this.calcularTasa(scoreTotal),
      detalles,
      recomendacion: scoreTotal >= 80 ? "Excelente perfil - Aprobación inmediata" :
        scoreTotal >= 65 ? "Buen perfil - Aprobación con condiciones estándar" :
        scoreTotal >= 50 ? "Perfil aceptable - Requiere garantía adicional" :
        scoreTotal >= 35 ? "Perfil de riesgo - Monto reducido sugerido" :
        "Perfil no elegible - Rechazado"
    };
  },

  calcularTasa(score) {
    // Tasa mensual inversamente proporcional al score, siempre bajo la TMC
    const tasaBase = 1.5; // % mensual mínima
    const tasaMax = TMC_MENSUAL_REF * 0.95; // Siempre bajo la TMC
    const factor = 1 - (score / 100);
    return Math.round((tasaBase + (tasaMax - tasaBase) * factor) * 100) / 100;
  }
};

// ============================================================
// DEMO DATA
// ============================================================
const demoSolicitudes = [
  { id: "SOL-001", nombre: "María González P.", rut: "12.345.678-9", monto: 150000, plazo: 15, score: 78, nivel: "B", estado: "aprobada", fecha: "2026-03-28", tasaInteres: 1.82 },
  { id: "SOL-002", nombre: "Juan Pérez L.", rut: "13.456.789-0", monto: 100000, plazo: 30, score: 62, nivel: "C", estado: "pendiente", fecha: "2026-03-29", tasaInteres: 2.15 },
  { id: "SOL-003", nombre: "Ana Muñoz R.", rut: "14.567.890-1", monto: 80000, plazo: 7, score: 91, nivel: "A", estado: "aprobada", fecha: "2026-03-27", tasaInteres: 1.58 },
  { id: "SOL-004", nombre: "Carlos Vega S.", rut: "15.678.901-2", monto: 200000, plazo: 30, score: 44, nivel: "D", estado: "rechazada", fecha: "2026-03-26", tasaInteres: 2.78 },
  { id: "SOL-005", nombre: "Patricia Rojas M.", rut: "16.789.012-3", monto: 120000, plazo: 20, score: 85, nivel: "A", estado: "en_curso", fecha: "2026-03-25", tasaInteres: 1.65 },
];

const demoPrestamistas = [
  { id: "PRE-001", nombre: "Inversiones Futuro SpA", rut: "76.123.456-7", montoDisponible: 5000000, prestamosActivos: 12, rendimiento: 14.2, verificado: true },
  { id: "PRE-002", nombre: "Roberto Silva M.", rut: "11.234.567-8", montoDisponible: 1500000, prestamosActivos: 4, rendimiento: 12.8, verificado: true },
  { id: "PRE-003", nombre: "Laura Martínez H.", rut: "12.345.678-9", montoDisponible: 800000, prestamosActivos: 2, rendimiento: 11.5, verificado: false },
];

const demoAnalytics = {
  totalPrestamos: 847,
  montoTotalColocado: 95400000,
  tasaMorosidad: 3.2,
  scoringPromedio: 72,
  ticketPromedio: 112600,
  plazoPromedio: 18,
  retornoPromedioPrestamista: 13.1,
  usuariosActivos: 1243,
  solicitudesMes: 156,
  aprobacionRate: 68.4,
};

// ============================================================
// ICONS (inline SVG)
// ============================================================
const Icons = {
  stairs: () => (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
      <rect x="16" y="2" width="10" height="8" rx="1" fill={BRAND.red}/>
      <rect x="8" y="10" width="10" height="8" rx="1" fill={BRAND.red}/>
      <rect x="0" y="18" width="10" height="8" rx="1" fill={BRAND.red}/>
    </svg>
  ),
  shield: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
    </svg>
  ),
  user: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
    </svg>
  ),
  wallet: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>
    </svg>
  ),
  chart: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>
    </svg>
  ),
  brain: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z"/>
      <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z"/>
    </svg>
  ),
  check: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12"/>
    </svg>
  ),
  x: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
  ),
  clock: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
    </svg>
  ),
  doc: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
    </svg>
  ),
  arrow: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
    </svg>
  ),
  alert: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
    </svg>
  ),
  fingerprint: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12C2 6.5 6.5 2 12 2a10 10 0 0 1 8 4"/><path d="M5 19.5C5.5 18 6 15 6 12c0-.7.12-1.37.34-2"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M9 6.8a6 6 0 0 1 9 5.2c0 .47 0 1.17-.02 2"/>
    </svg>
  ),
  home: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
    </svg>
  ),
  settings: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
    </svg>
  ),
};

// ============================================================
// UTILITY COMPONENTS
// ============================================================
const formatCLP = (n) => "$" + Math.round(n).toLocaleString("es-CL");
const formatPct = (n) => n.toFixed(1) + "%";

const Badge = ({ children, color = BRAND.green, small }) => (
  <span style={{
    display: "inline-flex", alignItems: "center", gap: 4,
    padding: small ? "2px 8px" : "4px 12px",
    borderRadius: 20,
    fontSize: small ? 10 : 11,
    fontWeight: 700,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    background: color + "18",
    color: color,
    border: `1px solid ${color}30`,
  }}>
    {children}
  </span>
);

const Card = ({ children, style, onClick, hover }) => (
  <div onClick={onClick} style={{
    background: BRAND.white,
    borderRadius: 16,
    padding: 24,
    border: `1px solid ${BRAND.gray200}`,
    transition: "all 0.2s ease",
    cursor: onClick ? "pointer" : "default",
    ...(hover ? { ":hover": { borderColor: BRAND.red } } : {}),
    ...style,
  }}>
    {children}
  </div>
);

const StatCard = ({ label, value, sub, icon, accent }) => (
  <div style={{
    background: BRAND.white,
    borderRadius: 16,
    padding: "20px 24px",
    border: `1px solid ${BRAND.gray200}`,
    display: "flex",
    alignItems: "flex-start",
    gap: 16,
  }}>
    <div style={{
      width: 44, height: 44,
      borderRadius: 12,
      background: (accent || BRAND.red) + "12",
      display: "flex", alignItems: "center", justifyContent: "center",
      color: accent || BRAND.red,
      flexShrink: 0,
    }}>
      {icon}
    </div>
    <div>
      <div style={{ fontSize: 13, color: BRAND.gray500, marginBottom: 4, fontWeight: 500 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color: BRAND.dark, letterSpacing: "-0.02em", lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: BRAND.gray500, marginTop: 4 }}>{sub}</div>}
    </div>
  </div>
);

const Button = ({ children, onClick, variant = "primary", size = "md", disabled, style: customStyle }) => {
  const styles = {
    primary: { background: BRAND.red, color: BRAND.white, border: "none" },
    secondary: { background: BRAND.white, color: BRAND.dark, border: `1px solid ${BRAND.gray300}` },
    ghost: { background: "transparent", color: BRAND.gray500, border: "none" },
    dark: { background: BRAND.dark, color: BRAND.white, border: "none" },
  };
  const sizes = {
    sm: { padding: "8px 16px", fontSize: 12 },
    md: { padding: "12px 24px", fontSize: 14 },
    lg: { padding: "16px 32px", fontSize: 16 },
  };
  return (
    <button onClick={onClick} disabled={disabled} style={{
      ...styles[variant],
      ...sizes[size],
      borderRadius: 12,
      fontWeight: 700,
      cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.5 : 1,
      transition: "all 0.2s ease",
      display: "inline-flex",
      alignItems: "center",
      gap: 8,
      fontFamily: "inherit",
      letterSpacing: "0.01em",
      ...customStyle,
    }}>
      {children}
    </button>
  );
};

const Input = ({ label, type = "text", value, onChange, placeholder, suffix, prefix }) => (
  <div style={{ marginBottom: 16 }}>
    {label && <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: BRAND.gray700, marginBottom: 6 }}>{label}</label>}
    <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
      {prefix && <span style={{ position: "absolute", left: 14, color: BRAND.gray500, fontSize: 14, fontWeight: 600 }}>{prefix}</span>}
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        style={{
          width: "100%",
          padding: "12px 16px",
          paddingLeft: prefix ? 36 : 16,
          paddingRight: suffix ? 50 : 16,
          borderRadius: 12,
          border: `1px solid ${BRAND.gray300}`,
          fontSize: 14,
          fontFamily: "inherit",
          color: BRAND.dark,
          background: BRAND.white,
          outline: "none",
          transition: "border-color 0.2s",
          boxSizing: "border-box",
        }}
        onFocus={(e) => e.target.style.borderColor = BRAND.red}
        onBlur={(e) => e.target.style.borderColor = BRAND.gray300}
      />
      {suffix && <span style={{ position: "absolute", right: 14, color: BRAND.gray500, fontSize: 13, fontWeight: 600 }}>{suffix}</span>}
    </div>
  </div>
);

const Select = ({ label, value, onChange, options }) => (
  <div style={{ marginBottom: 16 }}>
    {label && <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: BRAND.gray700, marginBottom: 6 }}>{label}</label>}
    <select value={value} onChange={onChange} style={{
      width: "100%", padding: "12px 16px", borderRadius: 12,
      border: `1px solid ${BRAND.gray300}`, fontSize: 14, fontFamily: "inherit",
      color: BRAND.dark, background: BRAND.white, outline: "none", cursor: "pointer",
      boxSizing: "border-box",
    }}>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  </div>
);

const ProgressBar = ({ value, max = 100, color = BRAND.red, height = 8 }) => (
  <div style={{ width: "100%", height, borderRadius: height, background: BRAND.gray200, overflow: "hidden" }}>
    <div style={{
      width: `${Math.min((value / max) * 100, 100)}%`,
      height: "100%",
      borderRadius: height,
      background: color,
      transition: "width 0.6s ease",
    }}/>
  </div>
);

const ScoreGauge = ({ score, nivel, color, size = 140 }) => {
  const circumference = Math.PI * (size - 20);
  const offset = circumference - (score / 100) * circumference;
  return (
    <div style={{ position: "relative", width: size, height: size * 0.6, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <svg width={size} height={size * 0.6} viewBox={`0 0 ${size} ${size * 0.6}`}>
        <path
          d={`M 10 ${size * 0.55} A ${(size - 20) / 2} ${(size - 20) / 2} 0 0 1 ${size - 10} ${size * 0.55}`}
          fill="none" stroke={BRAND.gray200} strokeWidth="10" strokeLinecap="round"
        />
        <path
          d={`M 10 ${size * 0.55} A ${(size - 20) / 2} ${(size - 20) / 2} 0 0 1 ${size - 10} ${size * 0.55}`}
          fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={circumference / 2}
          strokeDashoffset={(circumference / 2) * (1 - score / 100)}
          style={{ transition: "stroke-dashoffset 1s ease" }}
        />
      </svg>
      <div style={{ position: "absolute", textAlign: "center", top: "30%" }}>
        <div style={{ fontSize: size * 0.25, fontWeight: 900, color: BRAND.dark, lineHeight: 1 }}>{score}</div>
        <div style={{ fontSize: size * 0.11, fontWeight: 800, color, letterSpacing: "0.1em" }}>Nivel {nivel}</div>
      </div>
    </div>
  );
};

const Tabs = ({ tabs, active, onChange }) => (
  <div style={{ display: "flex", gap: 4, background: BRAND.gray100, borderRadius: 12, padding: 4 }}>
    {tabs.map(t => (
      <button key={t.id} onClick={() => onChange(t.id)} style={{
        flex: 1, padding: "10px 16px", borderRadius: 10, border: "none",
        background: active === t.id ? BRAND.white : "transparent",
        color: active === t.id ? BRAND.dark : BRAND.gray500,
        fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit",
        boxShadow: active === t.id ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
        transition: "all 0.2s ease",
      }}>
        {t.label}
      </button>
    ))}
  </div>
);

// ============================================================
// CONTRATO LEGAL
// ============================================================
const ContratoMutuo = ({ solicitud }) => {
  const fecha = new Date().toLocaleDateString("es-CL", { year: "numeric", month: "long", day: "numeric" });
  return (
    <div style={{ background: BRAND.white, borderRadius: 16, padding: 32, border: `1px solid ${BRAND.gray200}`, maxHeight: 500, overflow: "auto", fontSize: 13, lineHeight: 1.8, color: BRAND.gray700 }}>
      <div style={{ textAlign: "center", marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 8 }}>
          <Icons.stairs />
          <span style={{ fontSize: 18, fontWeight: 800, color: BRAND.dark }}>SCALA</span>
        </div>
        <h3 style={{ fontSize: 16, fontWeight: 800, color: BRAND.dark, margin: 0 }}>CONTRATO DE MUTUO CON INTERÉS</h3>
        <p style={{ color: BRAND.gray500, fontSize: 12 }}>Plataforma SavIA - Microcréditos P2P</p>
        <p style={{ color: BRAND.gray500, fontSize: 11 }}>Regulado bajo Ley 21.521 (Ley Fintech) y Ley 18.010</p>
      </div>

      <p>En Santiago de Chile, a {fecha}, entre:</p>

      <p><strong>EL PRESTAMISTA:</strong> [Nombre completo], RUT [XX.XXX.XXX-X], con domicilio en [dirección], debidamente identificado y verificado en la plataforma SavIA de Scala SpA, en adelante "El Prestamista".</p>

      <p><strong>EL SOLICITANTE/MUTUARIO:</strong> {solicitud?.nombre || "[Nombre completo]"}, RUT {solicitud?.rut || "[XX.XXX.XXX-X]"}, con domicilio en [dirección], debidamente identificado y verificado mediante sistema biométrico, cédula de identidad y validación de RUT en la plataforma SavIA, en adelante "El Mutuario".</p>

      <p><strong>SCALA SpA:</strong> RUT [XX.XXX.XXX-X], representada legalmente por [nombre], en calidad de intermediario tecnológico registrado bajo la Ley 21.521, en adelante "La Plataforma".</p>

      <p style={{ fontWeight: 700, color: BRAND.dark }}>CLÁUSULA PRIMERA: DEL MUTUO</p>
      <p>El Prestamista entrega al Mutuario, a través de La Plataforma, la suma de {solicitud ? formatCLP(solicitud.monto) : "[monto]"} (pesos chilenos), a título de mutuo con interés, conforme a las condiciones establecidas en el presente contrato.</p>

      <p style={{ fontWeight: 700, color: BRAND.dark }}>CLÁUSULA SEGUNDA: PLAZO Y RESTITUCIÓN</p>
      <p>El Mutuario se obliga a restituir el capital más los intereses pactados dentro de un plazo de {solicitud?.plazo || "[X]"} días corridos contados desde la fecha de desembolso. La restitución se realizará a través de los medios de pago habilitados en La Plataforma.</p>

      <p style={{ fontWeight: 700, color: BRAND.dark }}>CLÁUSULA TERCERA: INTERESES</p>
      <p>Se pacta una tasa de interés mensual de {solicitud?.tasaInteres || "[X]"}%, equivalente a una tasa anual de {solicitud ? (solicitud.tasaInteres * 12).toFixed(1) : "[X]"}%, la cual en ningún caso excederá la Tasa Máxima Convencional vigente publicada por la CMF conforme al artículo 6° de la Ley 18.010. La Plataforma cobrará una comisión de intermediación del {COMISION_SCALA}% sobre el monto total de la operación, que se descontará al momento del repago.</p>

      <p style={{ fontWeight: 700, color: BRAND.dark }}>CLÁUSULA CUARTA: MORA E INCUMPLIMIENTO</p>
      <p>En caso de mora en el pago, se aplicará el interés máximo convencional vigente sobre el saldo adeudado, por los días de atraso. El Mutuario autoriza expresamente a La Plataforma y al Prestamista para:</p>
      <p>a) Reportar la morosidad ante los registros de información comercial autorizados (DICOM/Equifax Chile), conforme a la Ley 19.628 sobre Protección de la Vida Privada.</p>
      <p>b) Iniciar las acciones de cobranza extrajudicial y judicial que correspondan.</p>
      <p>c) Informar la deuda al sistema de información financiera de la CMF, según corresponda.</p>

      <p style={{ fontWeight: 700, color: BRAND.dark }}>CLÁUSULA QUINTA: CONSENTIMIENTO PARA TRATAMIENTO DE DATOS</p>
      <p>El Mutuario autoriza expresamente a Scala SpA para recopilar, almacenar, procesar y analizar sus datos personales y financieros, incluyendo pero no limitado a: historial de pagos de servicios básicos, comportamiento de compras, datos biométricos, información laboral y referencias personales, todo ello con el propósito de evaluar su capacidad crediticia mediante el motor de riesgo SavIA y mejorar los servicios de la plataforma, conforme a la Ley 19.628 y demás normativa aplicable.</p>

      <p style={{ fontWeight: 700, color: BRAND.dark }}>CLÁUSULA SEXTA: VERIFICACIÓN DE IDENTIDAD (KYC/AML)</p>
      <p>Ambas partes declaran haber completado el proceso de verificación de identidad (Know Your Customer) y prevención de lavado de activos (Anti-Money Laundering) conforme a la Ley 19.913 y las normativas de la Unidad de Análisis Financiero (UAF). El incumplimiento de esta obligación faculta a La Plataforma para suspender o cancelar la operación.</p>

      <p style={{ fontWeight: 700, color: BRAND.dark }}>CLÁUSULA SÉPTIMA: RESOLUCIÓN DE CONTROVERSIAS</p>
      <p>Las partes acuerdan someter cualquier controversia derivada del presente contrato a la jurisdicción de los Tribunales Ordinarios de Justicia de Santiago de Chile, o alternativamente al sistema de mediación de SERNAC, según corresponda.</p>

      <p style={{ fontWeight: 700, color: BRAND.dark }}>CLÁUSULA OCTAVA: DECLARACIONES</p>
      <p>El Prestamista declara que los fondos utilizados para esta operación tienen origen lícito y que cumple con todas las obligaciones tributarias correspondientes. El Mutuario declara que la información proporcionada es veraz y completa, y que tiene la capacidad legal y económica para asumir la obligación aquí pactada.</p>

      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 32, paddingTop: 24, borderTop: `1px solid ${BRAND.gray200}` }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ width: 180, borderBottom: `1px solid ${BRAND.gray700}`, marginBottom: 8, height: 40 }}/>
          <div style={{ fontSize: 12, fontWeight: 600 }}>EL PRESTAMISTA</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ width: 180, borderBottom: `1px solid ${BRAND.gray700}`, marginBottom: 8, height: 40 }}/>
          <div style={{ fontSize: 12, fontWeight: 600 }}>EL MUTUARIO</div>
        </div>
      </div>

      <div style={{ textAlign: "center", marginTop: 24, padding: "12px", background: BRAND.cream, borderRadius: 8, fontSize: 11, color: BRAND.gray500 }}>
        Documento generado por SavIA - Motor de Riesgo Inteligente | Scala SpA<br/>
        Regulado por CMF Chile bajo Ley 21.521 | Firmado electrónicamente conforme Ley 19.799
      </div>
    </div>
  );
};

// ============================================================
// VIEW: SOLICITANTE
// ============================================================
const VistaSolicitante = () => {
  const [step, setStep] = useState(0);
  const [formData, setFormData] = useState({
    nombre: "", rut: "", email: "", telefono: "",
    monto: 100000, plazo: 15, motivo: "personal",
    // Verificación
    rutVerificado: false, biometricaFacial: false, carnetVerificado: false, direccionVerificada: false,
    // Servicios
    pagosLuz: 6, pagosAgua: 6, pagosInternet: 6, pagosGas: 3,
    // Financiero
    ingresosMensuales: 600000, comprasMensualesPromedio: 300000,
    cuentaBancaria: true, antiguedadCuenta: 18, morosidadActual: false,
    // Laboral
    tipoEmpleo: "dependiente", antiguedadLaboral: 24, contratoTrabajo: true, cotizacionesAlDia: true,
    // Social
    referenciasVerificadas: 2, comunidad: false, redesSociales: true,
    // Historial
    prestamosAnteriores: 0, prestamosRepagados: 0, pagosATiempo: false,
  });
  const [scoring, setScoring] = useState(null);
  const [showContrato, setShowContrato] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleChange = (field) => (e) => {
    const val = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setFormData(prev => ({ ...prev, [field]: e.target.type === "number" ? Number(val) : val }));
  };

  const runScoring = () => {
    setIsProcessing(true);
    setTimeout(() => {
      const result = SavIAEngine.calcularScore(formData);
      setScoring(result);
      setIsProcessing(false);
      setStep(3);
    }, 2000);
  };

  const steps = [
    { title: "Identificación", icon: <Icons.fingerprint /> },
    { title: "Solicitud", icon: <Icons.wallet /> },
    { title: "Perfil Financiero", icon: <Icons.chart /> },
    { title: "Resultado SavIA", icon: <Icons.brain /> },
  ];

  return (
    <div>
      {/* Steps */}
      <div style={{ display: "flex", gap: 8, marginBottom: 32, overflowX: "auto", paddingBottom: 8 }}>
        {steps.map((s, i) => (
          <div key={i} onClick={() => i < step && setStep(i)} style={{
            flex: 1, minWidth: 120,
            display: "flex", alignItems: "center", gap: 10,
            padding: "12px 16px", borderRadius: 12,
            background: i === step ? BRAND.red + "10" : i < step ? BRAND.green + "10" : BRAND.gray100,
            border: `1.5px solid ${i === step ? BRAND.red : i < step ? BRAND.green : BRAND.gray200}`,
            cursor: i < step ? "pointer" : "default",
            transition: "all 0.2s",
          }}>
            <div style={{
              width: 28, height: 28, borderRadius: 8,
              background: i === step ? BRAND.red : i < step ? BRAND.green : BRAND.gray300,
              color: BRAND.white, display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 13, fontWeight: 800,
            }}>
              {i < step ? <Icons.check /> : i + 1}
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, color: i === step ? BRAND.red : i < step ? BRAND.green : BRAND.gray500 }}>
              {s.title}
            </div>
          </div>
        ))}
      </div>

      {/* Step 0: Identificación */}
      {step === 0 && (
        <Card>
          <h3 style={{ fontSize: 20, fontWeight: 800, color: BRAND.dark, margin: "0 0 8px 0" }}>Verificación de Identidad</h3>
          <p style={{ color: BRAND.gray500, fontSize: 13, margin: "0 0 24px 0" }}>Cumplimiento KYC/AML conforme Ley 19.913 y UAF</p>
          
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <Input label="Nombre completo" value={formData.nombre} onChange={handleChange("nombre")} placeholder="María González Pérez" />
            <Input label="RUT" value={formData.rut} onChange={handleChange("rut")} placeholder="12.345.678-9" />
            <Input label="Email" type="email" value={formData.email} onChange={handleChange("email")} placeholder="maria@email.com" />
            <Input label="Teléfono" value={formData.telefono} onChange={handleChange("telefono")} placeholder="+56 9 1234 5678" />
          </div>

          <div style={{ marginTop: 24 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: BRAND.gray700, display: "block", marginBottom: 12 }}>Verificaciones biométricas</label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {[
                { field: "rutVerificado", label: "RUT verificado en SII", desc: "Validación automática" },
                { field: "biometricaFacial", label: "Biometría facial", desc: "Reconocimiento facial con IA" },
                { field: "carnetVerificado", label: "Cédula de identidad", desc: "OCR + validación Registro Civil" },
                { field: "direccionVerificada", label: "Domicilio verificado", desc: "Geolocalización + comprobante" },
              ].map(v => (
                <div key={v.field} onClick={() => setFormData(p => ({ ...p, [v.field]: !p[v.field] }))} style={{
                  padding: 16, borderRadius: 12,
                  border: `1.5px solid ${formData[v.field] ? BRAND.green : BRAND.gray200}`,
                  background: formData[v.field] ? BRAND.green + "08" : BRAND.white,
                  cursor: "pointer", transition: "all 0.2s",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{
                      width: 24, height: 24, borderRadius: 6,
                      background: formData[v.field] ? BRAND.green : BRAND.gray200,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      color: BRAND.white, transition: "all 0.2s",
                    }}>
                      {formData[v.field] && <Icons.check />}
                    </div>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: BRAND.dark }}>{v.label}</div>
                      <div style={{ fontSize: 11, color: BRAND.gray500 }}>{v.desc}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 24, display: "flex", justifyContent: "flex-end" }}>
            <Button onClick={() => setStep(1)}>Continuar <Icons.arrow /></Button>
          </div>
        </Card>
      )}

      {/* Step 1: Solicitud */}
      {step === 1 && (
        <Card>
          <h3 style={{ fontSize: 20, fontWeight: 800, color: BRAND.dark, margin: "0 0 8px 0" }}>Detalles del Préstamo</h3>
          <p style={{ color: BRAND.gray500, fontSize: 13, margin: "0 0 24px 0" }}>Montos hasta $200 USD (~{formatCLP(190000)}) | Plazos hasta 30 días</p>

          <div style={{ marginBottom: 24 }}>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: BRAND.gray700, marginBottom: 12 }}>
              Monto solicitado: <span style={{ color: BRAND.red, fontSize: 20, fontWeight: 800 }}>{formatCLP(formData.monto)}</span>
            </label>
            <input type="range" min={10000} max={190000} step={5000} value={formData.monto}
              onChange={handleChange("monto")}
              style={{ width: "100%", accentColor: BRAND.red }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: BRAND.gray500, marginTop: 4 }}>
              <span>{formatCLP(10000)}</span><span>{formatCLP(190000)}</span>
            </div>
          </div>

          <div style={{ marginBottom: 24 }}>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: BRAND.gray700, marginBottom: 12 }}>
              Plazo: <span style={{ color: BRAND.red, fontSize: 20, fontWeight: 800 }}>{formData.plazo} días</span>
            </label>
            <input type="range" min={3} max={30} step={1} value={formData.plazo}
              onChange={handleChange("plazo")}
              style={{ width: "100%", accentColor: BRAND.red }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: BRAND.gray500, marginTop: 4 }}>
              <span>3 días</span><span>30 días</span>
            </div>
          </div>

          <Select label="Motivo del préstamo" value={formData.motivo} onChange={handleChange("motivo")} options={[
            { value: "personal", label: "Gastos personales" },
            { value: "salud", label: "Salud / Emergencia médica" },
            { value: "educacion", label: "Educación" },
            { value: "negocio", label: "Capital de trabajo / Negocio" },
            { value: "deuda", label: "Consolidación de deuda" },
            { value: "otro", label: "Otro" },
          ]} />

          {/* Simulación */}
          <div style={{ background: BRAND.cream, borderRadius: 12, padding: 20, marginTop: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: BRAND.dark, marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
              <Icons.chart /> Simulación estimada
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, fontSize: 13 }}>
              <div>
                <div style={{ color: BRAND.gray500, fontSize: 11 }}>Interés est. (mensual)</div>
                <div style={{ fontWeight: 800, color: BRAND.dark }}>~2.0%</div>
              </div>
              <div>
                <div style={{ color: BRAND.gray500, fontSize: 11 }}>Monto a devolver</div>
                <div style={{ fontWeight: 800, color: BRAND.dark }}>{formatCLP(formData.monto * (1 + 0.02 * formData.plazo / 30))}</div>
              </div>
              <div>
                <div style={{ color: BRAND.gray500, fontSize: 11 }}>Costo del crédito</div>
                <div style={{ fontWeight: 800, color: BRAND.red }}>{formatCLP(formData.monto * 0.02 * formData.plazo / 30)}</div>
              </div>
            </div>
            <div style={{ fontSize: 10, color: BRAND.gray500, marginTop: 8 }}>
              * Tasa referencial. La tasa final dependerá del resultado de su evaluación SavIA. Siempre bajo la TMC vigente (CMF).
            </div>
          </div>

          <div style={{ marginTop: 24, display: "flex", justifyContent: "space-between" }}>
            <Button variant="secondary" onClick={() => setStep(0)}>Volver</Button>
            <Button onClick={() => setStep(2)}>Continuar <Icons.arrow /></Button>
          </div>
        </Card>
      )}

      {/* Step 2: Perfil */}
      {step === 2 && (
        <Card>
          <h3 style={{ fontSize: 20, fontWeight: 800, color: BRAND.dark, margin: "0 0 8px 0" }}>Perfil Financiero Integral</h3>
          <p style={{ color: BRAND.gray500, fontSize: 13, margin: "0 0 24px 0" }}>El motor SavIA analiza múltiples variables para un scoring justo e inclusivo</p>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
            <div>
              <h4 style={{ fontSize: 14, fontWeight: 700, color: BRAND.dark, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ color: BRAND.red }}>01</span> Servicios Básicos al Día
              </h4>
              <Select label="Meses pagando luz puntualmente" value={formData.pagosLuz} onChange={(e) => setFormData(p => ({...p, pagosLuz: Number(e.target.value)}))} options={[
                { value: 0, label: "Sin información" }, { value: 3, label: "3+ meses" }, { value: 6, label: "6+ meses" }, { value: 12, label: "12+ meses" },
              ]} />
              <Select label="Meses pagando agua" value={formData.pagosAgua} onChange={(e) => setFormData(p => ({...p, pagosAgua: Number(e.target.value)}))} options={[
                { value: 0, label: "Sin información" }, { value: 3, label: "3+ meses" }, { value: 6, label: "6+ meses" }, { value: 12, label: "12+ meses" },
              ]} />
              <Select label="Meses pagando internet" value={formData.pagosInternet} onChange={(e) => setFormData(p => ({...p, pagosInternet: Number(e.target.value)}))} options={[
                { value: 0, label: "Sin información" }, { value: 3, label: "3+ meses" }, { value: 6, label: "6+ meses" }, { value: 12, label: "12+ meses" },
              ]} />
            </div>

            <div>
              <h4 style={{ fontSize: 14, fontWeight: 700, color: BRAND.dark, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ color: BRAND.red }}>02</span> Situación Financiera
              </h4>
              <Input label="Ingresos mensuales" type="number" value={formData.ingresosMensuales} onChange={(e) => setFormData(p => ({...p, ingresosMensuales: Number(e.target.value)}))} prefix="$" />
              <Input label="Gastos mensuales promedio" type="number" value={formData.comprasMensualesPromedio} onChange={(e) => setFormData(p => ({...p, comprasMensualesPromedio: Number(e.target.value)}))} prefix="$" />
              <div style={{ display: "flex", gap: 12 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                  <input type="checkbox" checked={formData.cuentaBancaria} onChange={handleChange("cuentaBancaria")} style={{ accentColor: BRAND.red }} />
                  Cuenta bancaria
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                  <input type="checkbox" checked={!formData.morosidadActual} onChange={() => setFormData(p => ({...p, morosidadActual: !p.morosidadActual}))} style={{ accentColor: BRAND.red }} />
                  Sin morosidad
                </label>
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: 14, fontWeight: 700, color: BRAND.dark, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ color: BRAND.red }}>03</span> Situación Laboral
              </h4>
              <Select label="Tipo de empleo" value={formData.tipoEmpleo} onChange={handleChange("tipoEmpleo")} options={[
                { value: "dependiente", label: "Dependiente (contrato)" },
                { value: "independiente", label: "Independiente (boleta)" },
                { value: "informal", label: "Informal" },
                { value: "desempleado", label: "Desempleado" },
              ]} />
              <Select label="Antigüedad laboral" value={formData.antiguedadLaboral} onChange={(e) => setFormData(p => ({...p, antiguedadLaboral: Number(e.target.value)}))} options={[
                { value: 0, label: "Menos de 6 meses" }, { value: 6, label: "6-12 meses" }, { value: 12, label: "1-2 años" }, { value: 24, label: "2+ años" },
              ]} />
            </div>

            <div>
              <h4 style={{ fontSize: 14, fontWeight: 700, color: BRAND.dark, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ color: BRAND.red }}>04</span> Red y Referencias
              </h4>
              <Select label="Referencias verificables" value={formData.referenciasVerificadas} onChange={(e) => setFormData(p => ({...p, referenciasVerificadas: Number(e.target.value)}))} options={[
                { value: 0, label: "Ninguna" }, { value: 1, label: "1 referencia" }, { value: 2, label: "2 referencias" }, { value: 3, label: "3+ referencias" },
              ]} />
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                  <input type="checkbox" checked={formData.cotizacionesAlDia} onChange={handleChange("cotizacionesAlDia")} style={{ accentColor: BRAND.red }} />
                  Cotizaciones previsionales al día
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                  <input type="checkbox" checked={formData.redesSociales} onChange={handleChange("redesSociales")} style={{ accentColor: BRAND.red }} />
                  Perfil de redes sociales verificado
                </label>
              </div>
            </div>
          </div>

          <div style={{ marginTop: 24, display: "flex", justifyContent: "space-between" }}>
            <Button variant="secondary" onClick={() => setStep(1)}>Volver</Button>
            <Button onClick={runScoring}>
              {isProcessing ? "Analizando con SavIA..." : "Ejecutar Motor de Riesgo SavIA"}
              <Icons.brain />
            </Button>
          </div>
        </Card>
      )}

      {/* Step 3: Resultado */}
      {step === 3 && scoring && (
        <div>
          {/* Score Principal */}
          <Card style={{ textAlign: "center", marginBottom: 24 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 4 }}>
              <Icons.brain />
              <span style={{ fontSize: 14, fontWeight: 700, color: BRAND.red, letterSpacing: "0.05em" }}>RESULTADO SavIA</span>
            </div>
            <ScoreGauge score={scoring.score} nivel={scoring.nivel} color={scoring.color} size={200} />
            
            <div style={{
              display: "inline-block", padding: "8px 24px", borderRadius: 12,
              background: scoring.aprobado ? BRAND.green + "15" : BRAND.red + "15",
              color: scoring.aprobado ? BRAND.green : BRAND.red,
              fontWeight: 800, fontSize: 14, marginTop: 8,
            }}>
              {scoring.aprobado ? "APROBADO" : "NO APROBADO"}
            </div>
            <p style={{ color: BRAND.gray500, fontSize: 13, marginTop: 8 }}>{scoring.recomendacion}</p>

            {scoring.aprobado && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginTop: 20, background: BRAND.cream, borderRadius: 12, padding: 20 }}>
                <div>
                  <div style={{ fontSize: 11, color: BRAND.gray500 }}>Tasa mensual asignada</div>
                  <div style={{ fontSize: 24, fontWeight: 900, color: BRAND.dark }}>{scoring.tasaInteres}%</div>
                  <div style={{ fontSize: 10, color: BRAND.green }}>Bajo TMC vigente ({TMC_MENSUAL_REF}%)</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: BRAND.gray500 }}>Monto a devolver</div>
                  <div style={{ fontSize: 24, fontWeight: 900, color: BRAND.dark }}>
                    {formatCLP(formData.monto * (1 + scoring.tasaInteres / 100 * formData.plazo / 30))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: BRAND.gray500 }}>Costo total del crédito</div>
                  <div style={{ fontSize: 24, fontWeight: 900, color: BRAND.red }}>
                    {formatCLP(formData.monto * scoring.tasaInteres / 100 * formData.plazo / 30)}
                  </div>
                </div>
              </div>
            )}
          </Card>

          {/* Desglose del Score */}
          <Card style={{ marginBottom: 24 }}>
            <h4 style={{ fontSize: 16, fontWeight: 800, color: BRAND.dark, margin: "0 0 20px 0" }}>Desglose del Scoring SavIA</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {[
                { key: "identidad", label: "Verificación de Identidad", weight: 15 },
                { key: "serviciosBasicos", label: "Pago de Servicios Básicos", weight: 20 },
                { key: "comportamientoFinanciero", label: "Comportamiento Financiero", weight: 25 },
                { key: "estabilidadLaboral", label: "Estabilidad Laboral", weight: 15 },
                { key: "redSocial", label: "Red Social y Referencias", weight: 10 },
                { key: "historialPlataforma", label: "Historial en Plataforma", weight: 15 },
              ].map(item => (
                <div key={item.key}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: BRAND.dark }}>{item.label}</span>
                    <span style={{ fontSize: 13, fontWeight: 800, color: scoring.detalles[item.key] >= 70 ? BRAND.green : scoring.detalles[item.key] >= 40 ? BRAND.yellow : BRAND.red }}>
                      {scoring.detalles[item.key]}/100 <span style={{ fontWeight: 500, color: BRAND.gray500 }}>({item.weight}%)</span>
                    </span>
                  </div>
                  <ProgressBar value={scoring.detalles[item.key]} color={scoring.detalles[item.key] >= 70 ? BRAND.green : scoring.detalles[item.key] >= 40 ? BRAND.yellow : BRAND.red} />
                </div>
              ))}
            </div>
          </Card>

          {/* Acciones */}
          <div style={{ display: "flex", gap: 12 }}>
            {scoring.aprobado && (
              <>
                <Button onClick={() => setShowContrato(true)} style={{ flex: 1 }}>
                  <Icons.doc /> Ver Contrato
                </Button>
                <Button variant="dark" style={{ flex: 1 }}>
                  Aceptar y Firmar Electrónicamente
                </Button>
              </>
            )}
            <Button variant="secondary" onClick={() => { setStep(0); setScoring(null); }}>
              Nueva Solicitud
            </Button>
          </div>

          {showContrato && (
            <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 20 }}>
              <div style={{ maxWidth: 700, width: "100%", maxHeight: "90vh", position: "relative" }}>
                <button onClick={() => setShowContrato(false)} style={{
                  position: "absolute", top: -12, right: -12, width: 32, height: 32, borderRadius: 16,
                  background: BRAND.dark, color: BRAND.white, border: "none", cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1,
                }}>
                  <Icons.x />
                </button>
                <ContratoMutuo solicitud={{ nombre: formData.nombre, rut: formData.rut, monto: formData.monto, plazo: formData.plazo, tasaInteres: scoring.tasaInteres }} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Processing Animation */}
      {isProcessing && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div style={{ textAlign: "center", color: BRAND.white }}>
            <div style={{ marginBottom: 24 }}>
              <Icons.brain />
            </div>
            <div style={{ fontSize: 24, fontWeight: 800, marginBottom: 8 }}>SavIA está analizando tu perfil</div>
            <div style={{ fontSize: 14, color: BRAND.gray300, marginBottom: 24 }}>Motor de riesgo inteligente procesando múltiples variables...</div>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              {["Identidad", "Servicios", "Finanzas", "Empleo", "Red Social"].map((label, i) => (
                <div key={i} style={{
                  padding: "6px 12px", borderRadius: 8, fontSize: 11, fontWeight: 600,
                  background: BRAND.red + "30", color: BRAND.red,
                  animation: `pulse 1.5s ease-in-out ${i * 0.3}s infinite`,
                }}>
                  {label}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================
// VIEW: PRESTAMISTA
// ============================================================
const VistaPrestamista = () => {
  const [tab, setTab] = useState("oportunidades");
  const [selectedSol, setSelectedSol] = useState(null);

  const oportunidades = demoSolicitudes.filter(s => s.estado === "pendiente" || s.estado === "aprobada");

  return (
    <div>
      <Tabs tabs={[
        { id: "oportunidades", label: "Oportunidades" },
        { id: "miCartera", label: "Mi Cartera" },
        { id: "rendimiento", label: "Rendimiento" },
        { id: "kyc", label: "Mi Verificación" },
      ]} active={tab} onChange={setTab} />

      <div style={{ marginTop: 24 }}>
        {tab === "oportunidades" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 24 }}>
              <StatCard label="Oportunidades activas" value={oportunidades.length} icon={<Icons.wallet />} />
              <StatCard label="Rendimiento promedio" value="13.1%" sub="anualizado" icon={<Icons.chart />} accent={BRAND.green} />
              <StatCard label="Tasa morosidad" value="3.2%" sub="de la plataforma" icon={<Icons.shield />} accent={BRAND.blue} />
            </div>

            <div style={{ marginBottom: 16 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: BRAND.dark, margin: 0 }}>Solicitudes disponibles para invertir</h3>
              <p style={{ color: BRAND.gray500, fontSize: 13, margin: "4px 0 0 0" }}>Todas evaluadas por el motor de riesgo SavIA</p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {oportunidades.map(sol => (
                <div key={sol.id} onClick={() => setSelectedSol(sol)} style={{
                  background: BRAND.white, borderRadius: 16, padding: 20,
                  border: `1px solid ${selectedSol?.id === sol.id ? BRAND.red : BRAND.gray200}`,
                  cursor: "pointer", transition: "all 0.2s",
                  display: "grid", gridTemplateColumns: "1fr auto auto auto auto", gap: 20, alignItems: "center",
                }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: BRAND.dark }}>{sol.nombre}</div>
                    <div style={{ fontSize: 12, color: BRAND.gray500 }}>{sol.id} | {sol.fecha}</div>
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: BRAND.gray500 }}>Monto</div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: BRAND.dark }}>{formatCLP(sol.monto)}</div>
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: BRAND.gray500 }}>Plazo</div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: BRAND.dark }}>{sol.plazo}d</div>
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: BRAND.gray500 }}>Score SavIA</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "center" }}>
                      <div style={{
                        width: 28, height: 28, borderRadius: 8,
                        background: sol.score >= 70 ? BRAND.green : sol.score >= 50 ? BRAND.yellow : BRAND.red,
                        color: BRAND.white, display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 12, fontWeight: 900,
                      }}>
                        {sol.nivel}
                      </div>
                      <span style={{ fontSize: 16, fontWeight: 800 }}>{sol.score}</span>
                    </div>
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: BRAND.gray500 }}>Tu ganancia est.</div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: BRAND.green }}>
                      {formatCLP(sol.monto * (sol.tasaInteres / 100 * sol.plazo / 30) - sol.monto * (COMISION_SCALA / 100 * sol.plazo / 30))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {selectedSol && (
              <Card style={{ marginTop: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: BRAND.dark }}>Detalle de inversión: {selectedSol.id}</h4>
                    <p style={{ color: BRAND.gray500, fontSize: 13, margin: "4px 0 0 0" }}>{selectedSol.nombre}</p>
                  </div>
                  <Badge color={selectedSol.score >= 70 ? BRAND.green : BRAND.yellow}>Score {selectedSol.score} | Nivel {selectedSol.nivel}</Badge>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginTop: 20, background: BRAND.cream, borderRadius: 12, padding: 20 }}>
                  <div>
                    <div style={{ fontSize: 11, color: BRAND.gray500 }}>Inversión</div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: BRAND.dark }}>{formatCLP(selectedSol.monto)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: BRAND.gray500 }}>Recibirás</div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: BRAND.green }}>
                      {formatCLP(selectedSol.monto * (1 + (selectedSol.tasaInteres - COMISION_SCALA) / 100 * selectedSol.plazo / 30))}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: BRAND.gray500 }}>Tasa total</div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: BRAND.dark }}>{selectedSol.tasaInteres}% <span style={{ fontSize: 12, fontWeight: 500 }}>mensual</span></div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: BRAND.gray500 }}>Comisión Scala</div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: BRAND.gray500 }}>{COMISION_SCALA}%</div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
                  <Button style={{ flex: 1 }}>Invertir {formatCLP(selectedSol.monto)}</Button>
                  <Button variant="secondary" onClick={() => setSelectedSol(null)}>Cerrar</Button>
                </div>
              </Card>
            )}
          </div>
        )}

        {tab === "miCartera" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 24 }}>
              <StatCard label="Inversión total activa" value={formatCLP(850000)} icon={<Icons.wallet />} />
              <StatCard label="Préstamos activos" value="5" icon={<Icons.doc />} accent={BRAND.blue} />
              <StatCard label="Próximo vencimiento" value="3 días" icon={<Icons.clock />} accent={BRAND.yellow} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {demoSolicitudes.filter(s => s.estado === "en_curso" || s.estado === "aprobada").map(sol => (
                <div key={sol.id} style={{
                  background: BRAND.white, borderRadius: 16, padding: 20,
                  border: `1px solid ${BRAND.gray200}`,
                  display: "grid", gridTemplateColumns: "1fr auto auto auto", gap: 20, alignItems: "center",
                }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: BRAND.dark }}>{sol.nombre}</div>
                    <div style={{ fontSize: 12, color: BRAND.gray500 }}>Vence en {sol.plazo} días</div>
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: BRAND.gray500 }}>Invertido</div>
                    <div style={{ fontWeight: 800 }}>{formatCLP(sol.monto)}</div>
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 11, color: BRAND.gray500 }}>Estado</div>
                    <Badge color={sol.estado === "en_curso" ? BRAND.blue : BRAND.green} small>
                      {sol.estado === "en_curso" ? "En curso" : "Aprobado"}
                    </Badge>
                  </div>
                  <div>
                    <ProgressBar value={65} color={BRAND.green} />
                    <div style={{ fontSize: 10, color: BRAND.gray500, marginTop: 4, textAlign: "center" }}>65% del plazo</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "rendimiento" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 24 }}>
              <StatCard label="Ganancia total" value={formatCLP(245000)} icon={<Icons.chart />} accent={BRAND.green} />
              <StatCard label="ROI promedio" value="14.2%" icon={<Icons.chart />} accent={BRAND.green} />
              <StatCard label="Préstamos completados" value="18" icon={<Icons.check />} accent={BRAND.blue} />
              <StatCard label="Tasa de recupero" value="96.8%" icon={<Icons.shield />} accent={BRAND.green} />
            </div>

            {/* Simple chart representation */}
            <Card>
              <h4 style={{ fontSize: 16, fontWeight: 800, color: BRAND.dark, margin: "0 0 20px 0" }}>Rendimiento mensual</h4>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 160, padding: "0 12px" }}>
                {[32, 45, 38, 52, 61, 48, 55, 72, 68, 78, 85, 92].map((v, i) => (
                  <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: BRAND.gray500 }}>{formatCLP(v * 1000)}</div>
                    <div style={{
                      width: "100%", height: `${v * 1.5}px`, borderRadius: 6,
                      background: i === 11 ? BRAND.red : BRAND.red + "30",
                      transition: "height 0.3s ease",
                    }}/>
                    <div style={{ fontSize: 9, color: BRAND.gray500 }}>
                      {["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"][i]}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === "kyc" && (
          <Card>
            <h3 style={{ fontSize: 18, fontWeight: 800, color: BRAND.dark, margin: "0 0 8px 0" }}>Verificación KYC/AML del Prestamista</h3>
            <p style={{ color: BRAND.gray500, fontSize: 13, margin: "0 0 24px 0" }}>
              Cumplimiento Ley 19.913 - Prevención de Lavado de Activos y Financiamiento del Terrorismo
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {[
                { label: "Verificación de identidad (RUT + Cédula)", status: "completado", desc: "Validado con Registro Civil" },
                { label: "Declaración de origen de fondos", status: "completado", desc: "Formulario DDJ completado" },
                { label: "Verificación de domicilio", status: "completado", desc: "Comprobante de domicilio verificado" },
                { label: "Screening PEP (Personas Expuestas Políticamente)", status: "completado", desc: "Sin coincidencias" },
                { label: "Screening listas restrictivas (OFAC, UE, ONU)", status: "completado", desc: "Sin coincidencias" },
                { label: "Declaración de actividad económica", status: "pendiente", desc: "Pendiente de envío" },
                { label: "Verificación biométrica avanzada", status: "pendiente", desc: "Programar videollamada" },
              ].map((item, i) => (
                <div key={i} style={{
                  display: "flex", alignItems: "center", gap: 16, padding: 16, borderRadius: 12,
                  border: `1px solid ${item.status === "completado" ? BRAND.green + "40" : BRAND.yellow + "40"}`,
                  background: item.status === "completado" ? BRAND.green + "05" : BRAND.yellow + "05",
                }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 8,
                    background: item.status === "completado" ? BRAND.green : BRAND.yellow,
                    color: BRAND.white, display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    {item.status === "completado" ? <Icons.check /> : <Icons.clock />}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: BRAND.dark }}>{item.label}</div>
                    <div style={{ fontSize: 12, color: BRAND.gray500 }}>{item.desc}</div>
                  </div>
                  <Badge color={item.status === "completado" ? BRAND.green : BRAND.yellow} small>
                    {item.status === "completado" ? "Verificado" : "Pendiente"}
                  </Badge>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 24, padding: 16, background: BRAND.cream, borderRadius: 12, display: "flex", alignItems: "flex-start", gap: 12 }}>
              <div style={{ color: BRAND.yellow, flexShrink: 0 }}><Icons.alert /></div>
              <div style={{ fontSize: 12, color: BRAND.gray700, lineHeight: 1.6 }}>
                <strong>Nota legal:</strong> Conforme a la Ley 19.913 y las directrices de la UAF, todos los prestamistas deben completar el proceso de verificación KYC/AML antes de poder realizar inversiones en la plataforma. Las operaciones son monitoreadas continuamente para detectar patrones inusuales. La información es tratada conforme a la Ley 19.628 de Protección de Datos Personales.
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};

// ============================================================
// VIEW: ADMIN SCALA
// ============================================================
const VistaAdmin = () => {
  const [tab, setTab] = useState("dashboard");
  const [selectedSol, setSelectedSol] = useState(null);

  return (
    <div>
      <Tabs tabs={[
        { id: "dashboard", label: "Dashboard" },
        { id: "solicitudes", label: "Solicitudes" },
        { id: "analytics", label: "Analytics" },
        { id: "compliance", label: "Compliance" },
      ]} active={tab} onChange={setTab} />

      <div style={{ marginTop: 24 }}>
        {tab === "dashboard" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 24 }}>
              <StatCard label="Préstamos totales" value={demoAnalytics.totalPrestamos} icon={<Icons.doc />} />
              <StatCard label="Monto colocado" value={formatCLP(demoAnalytics.montoTotalColocado)} icon={<Icons.wallet />} accent={BRAND.green} />
              <StatCard label="Usuarios activos" value={demoAnalytics.usuariosActivos} icon={<Icons.user />} accent={BRAND.blue} />
              <StatCard label="Tasa aprobación" value={formatPct(demoAnalytics.aprobacionRate)} icon={<Icons.chart />} accent={BRAND.green} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 24 }}>
              <Card>
                <h4 style={{ fontSize: 16, fontWeight: 800, color: BRAND.dark, margin: "0 0 16px 0" }}>Estado del Portafolio</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {[
                    { label: "Al día", value: 89.5, color: BRAND.green },
                    { label: "En gracia (1-7 días)", value: 7.3, color: BRAND.yellow },
                    { label: "Moroso (8-30 días)", value: 2.4, color: "#F97316" },
                    { label: "Default (30+ días)", value: 0.8, color: BRAND.red },
                  ].map(item => (
                    <div key={item.label}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: BRAND.dark }}>{item.label}</span>
                        <span style={{ fontSize: 13, fontWeight: 800, color: item.color }}>{item.value}%</span>
                      </div>
                      <ProgressBar value={item.value} color={item.color} height={6} />
                    </div>
                  ))}
                </div>
              </Card>

              <Card>
                <h4 style={{ fontSize: 16, fontWeight: 800, color: BRAND.dark, margin: "0 0 16px 0" }}>Distribución de Score SavIA</h4>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 12, height: 140, justifyContent: "center" }}>
                  {[
                    { nivel: "A", pct: 22, color: BRAND.green },
                    { nivel: "B", pct: 35, color: "#4ADE80" },
                    { nivel: "C", pct: 25, color: BRAND.yellow },
                    { nivel: "D", pct: 12, color: "#F97316" },
                    { nivel: "E", pct: 6, color: BRAND.red },
                  ].map(item => (
                    <div key={item.nivel} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                      <div style={{ fontSize: 12, fontWeight: 800, color: item.color }}>{item.pct}%</div>
                      <div style={{
                        width: "100%", height: `${item.pct * 4}px`, borderRadius: 8,
                        background: item.color, transition: "height 0.3s",
                      }}/>
                      <div style={{
                        width: 28, height: 28, borderRadius: 6,
                        background: item.color, color: BRAND.white,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 13, fontWeight: 900,
                      }}>
                        {item.nivel}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            <Card>
              <h4 style={{ fontSize: 16, fontWeight: 800, color: BRAND.dark, margin: "0 0 16px 0" }}>Métricas clave del negocio</h4>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 16 }}>
                <div style={{ textAlign: "center", padding: 16, background: BRAND.cream, borderRadius: 12 }}>
                  <div style={{ fontSize: 11, color: BRAND.gray500 }}>Ticket promedio</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: BRAND.dark }}>{formatCLP(demoAnalytics.ticketPromedio)}</div>
                </div>
                <div style={{ textAlign: "center", padding: 16, background: BRAND.cream, borderRadius: 12 }}>
                  <div style={{ fontSize: 11, color: BRAND.gray500 }}>Plazo promedio</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: BRAND.dark }}>{demoAnalytics.plazoPromedio} días</div>
                </div>
                <div style={{ textAlign: "center", padding: 16, background: BRAND.cream, borderRadius: 12 }}>
                  <div style={{ fontSize: 11, color: BRAND.gray500 }}>Score promedio</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: BRAND.dark }}>{demoAnalytics.scoringPromedio}</div>
                </div>
                <div style={{ textAlign: "center", padding: 16, background: BRAND.cream, borderRadius: 12 }}>
                  <div style={{ fontSize: 11, color: BRAND.gray500 }}>Morosidad</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: BRAND.green }}>{demoAnalytics.tasaMorosidad}%</div>
                </div>
                <div style={{ textAlign: "center", padding: 16, background: BRAND.cream, borderRadius: 12 }}>
                  <div style={{ fontSize: 11, color: BRAND.gray500 }}>Ingresos Scala (est.)</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: BRAND.red }}>{formatCLP(demoAnalytics.montoTotalColocado * COMISION_SCALA / 100)}</div>
                </div>
              </div>
            </Card>
          </div>
        )}

        {tab === "solicitudes" && (
          <div>
            <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
              {["todas", "pendiente", "aprobada", "rechazada", "en_curso"].map(f => (
                <Button key={f} variant="secondary" size="sm" style={{ textTransform: "capitalize" }}>{f === "todas" ? "Todas" : f.replace("_", " ")}</Button>
              ))}
            </div>

            <div style={{ background: BRAND.white, borderRadius: 16, border: `1px solid ${BRAND.gray200}`, overflow: "hidden" }}>
              <div style={{
                display: "grid", gridTemplateColumns: "0.6fr 1.2fr 0.8fr 0.6fr 0.6fr 0.5fr 0.8fr",
                padding: "12px 20px", background: BRAND.gray100,
                fontSize: 11, fontWeight: 700, color: BRAND.gray500, letterSpacing: "0.05em", textTransform: "uppercase",
              }}>
                <div>ID</div><div>Solicitante</div><div>Monto</div><div>Plazo</div><div>Score</div><div>Estado</div><div>Acciones</div>
              </div>
              {demoSolicitudes.map(sol => (
                <div key={sol.id} style={{
                  display: "grid", gridTemplateColumns: "0.6fr 1.2fr 0.8fr 0.6fr 0.6fr 0.5fr 0.8fr",
                  padding: "16px 20px", borderTop: `1px solid ${BRAND.gray100}`,
                  alignItems: "center", fontSize: 13,
                }}>
                  <div style={{ fontWeight: 700, color: BRAND.gray500, fontSize: 12 }}>{sol.id}</div>
                  <div>
                    <div style={{ fontWeight: 700, color: BRAND.dark }}>{sol.nombre}</div>
                    <div style={{ fontSize: 11, color: BRAND.gray500 }}>{sol.rut}</div>
                  </div>
                  <div style={{ fontWeight: 800 }}>{formatCLP(sol.monto)}</div>
                  <div>{sol.plazo} días</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div style={{
                      width: 24, height: 24, borderRadius: 6, fontSize: 11, fontWeight: 900,
                      background: sol.score >= 70 ? BRAND.green : sol.score >= 50 ? BRAND.yellow : BRAND.red,
                      color: BRAND.white, display: "flex", alignItems: "center", justifyContent: "center",
                    }}>{sol.nivel}</div>
                    {sol.score}
                  </div>
                  <div>
                    <Badge color={
                      sol.estado === "aprobada" ? BRAND.green :
                      sol.estado === "pendiente" ? BRAND.yellow :
                      sol.estado === "rechazada" ? BRAND.red :
                      BRAND.blue
                    } small>
                      {sol.estado.replace("_", " ")}
                    </Badge>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <Button size="sm" variant="secondary" onClick={() => setSelectedSol(sol)}>Ver</Button>
                    {sol.estado === "pendiente" && <Button size="sm">Aprobar</Button>}
                  </div>
                </div>
              ))}
            </div>

            {selectedSol && (
              <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 20 }}>
                <Card style={{ maxWidth: 600, width: "100%", position: "relative" }}>
                  <button onClick={() => setSelectedSol(null)} style={{
                    position: "absolute", top: 16, right: 16, background: "none", border: "none", cursor: "pointer", color: BRAND.gray500,
                  }}><Icons.x /></button>
                  <h3 style={{ fontSize: 18, fontWeight: 800, color: BRAND.dark, margin: "0 0 20px 0" }}>Detalle: {selectedSol.id}</h3>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                    <div><div style={{ fontSize: 11, color: BRAND.gray500 }}>Nombre</div><div style={{ fontWeight: 700 }}>{selectedSol.nombre}</div></div>
                    <div><div style={{ fontSize: 11, color: BRAND.gray500 }}>RUT</div><div style={{ fontWeight: 700 }}>{selectedSol.rut}</div></div>
                    <div><div style={{ fontSize: 11, color: BRAND.gray500 }}>Monto</div><div style={{ fontWeight: 700 }}>{formatCLP(selectedSol.monto)}</div></div>
                    <div><div style={{ fontSize: 11, color: BRAND.gray500 }}>Plazo</div><div style={{ fontWeight: 700 }}>{selectedSol.plazo} días</div></div>
                    <div><div style={{ fontSize: 11, color: BRAND.gray500 }}>Score SavIA</div><div style={{ fontWeight: 700 }}>{selectedSol.score} (Nivel {selectedSol.nivel})</div></div>
                    <div><div style={{ fontSize: 11, color: BRAND.gray500 }}>Tasa mensual</div><div style={{ fontWeight: 700 }}>{selectedSol.tasaInteres}%</div></div>
                  </div>
                  <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
                    {selectedSol.estado === "pendiente" && (
                      <>
                        <Button style={{ flex: 1 }}>Aprobar</Button>
                        <Button variant="secondary" style={{ flex: 1, color: BRAND.red, borderColor: BRAND.red }}>Rechazar</Button>
                      </>
                    )}
                    <Button variant="secondary" onClick={() => setSelectedSol(null)}>Cerrar</Button>
                  </div>
                </Card>
              </div>
            )}
          </div>
        )}

        {tab === "analytics" && (
          <div>
            <Card style={{ marginBottom: 24 }}>
              <h4 style={{ fontSize: 16, fontWeight: 800, color: BRAND.dark, margin: "0 0 8px 0" }}>Behavioral Analytics - Datos de Comportamiento</h4>
              <p style={{ color: BRAND.gray500, fontSize: 13, margin: "0 0 24px 0" }}>Datos recopilados para estrategias de incentivos y predicción de pagos</p>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
                {[
                  { label: "Tasa de pago a tiempo", value: "78.4%", trend: "+2.3%", color: BRAND.green },
                  { label: "Pago promedio anticipado", value: "3.2 días", trend: "+0.5 días", color: BRAND.green },
                  { label: "Tasa de reincidencia", value: "42.1%", trend: "+5.8%", color: BRAND.blue },
                  { label: "Hora pico de solicitudes", value: "19:30", trend: "Lun-Vie", color: BRAND.gray700 },
                  { label: "Monto más solicitado", value: formatCLP(80000), trend: "Mediana", color: BRAND.gray700 },
                  { label: "Tasa respuesta a recordatorios", value: "62.8%", trend: "+8.1%", color: BRAND.green },
                ].map((item, i) => (
                  <div key={i} style={{ padding: 16, background: BRAND.cream, borderRadius: 12 }}>
                    <div style={{ fontSize: 11, color: BRAND.gray500, marginBottom: 4 }}>{item.label}</div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: BRAND.dark }}>{item.value}</div>
                    <div style={{ fontSize: 11, color: item.color, fontWeight: 600, marginTop: 2 }}>{item.trend}</div>
                  </div>
                ))}
              </div>
            </Card>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <Card>
                <h4 style={{ fontSize: 14, fontWeight: 800, color: BRAND.dark, margin: "0 0 16px 0" }}>Patrones de comportamiento detectados</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[
                    "Usuarios que pagan servicios básicos al día tienen 3.2x más probabilidad de pagar a tiempo",
                    "El 68% de los morosos presentan caída en compras de supermercado 2 semanas antes del default",
                    "Recordatorios por WhatsApp a las 19:00 tienen 40% más efectividad que email",
                    "Usuarios con 2+ referencias verificadas tienen tasa de default 60% menor",
                    "Incentivo de 0.5% descuento por pago anticipado reduce morosidad en 15%",
                  ].map((insight, i) => (
                    <div key={i} style={{ display: "flex", gap: 10, padding: 12, background: BRAND.gray100, borderRadius: 8 }}>
                      <div style={{ color: BRAND.red, fontWeight: 900, fontSize: 14, flexShrink: 0 }}>#{i + 1}</div>
                      <div style={{ fontSize: 12, color: BRAND.gray700, lineHeight: 1.5 }}>{insight}</div>
                    </div>
                  ))}
                </div>
              </Card>

              <Card>
                <h4 style={{ fontSize: 14, fontWeight: 800, color: BRAND.dark, margin: "0 0 16px 0" }}>Estrategias de incentivos (A/B Testing)</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {[
                    { name: "Descuento por pago anticipado", status: "activo", result: "+15% pagos anticipados", color: BRAND.green },
                    { name: "Aumento de límite por buen historial", status: "activo", result: "+22% retención", color: BRAND.green },
                    { name: "Gamificación - Niveles de confianza", status: "testing", result: "En evaluación", color: BRAND.yellow },
                    { name: "Recordatorio inteligente adaptativo", status: "activo", result: "-18% morosidad", color: BRAND.green },
                    { name: "Referidos con beneficio mutuo", status: "planificado", result: "Próximamente", color: BRAND.gray500 },
                  ].map((strategy, i) => (
                    <div key={i} style={{
                      display: "flex", alignItems: "center", justifyContent: "space-between",
                      padding: 12, borderRadius: 8, border: `1px solid ${BRAND.gray200}`,
                    }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: BRAND.dark }}>{strategy.name}</div>
                        <div style={{ fontSize: 11, color: strategy.color, fontWeight: 600 }}>{strategy.result}</div>
                      </div>
                      <Badge color={strategy.color} small>{strategy.status}</Badge>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        )}

        {tab === "compliance" && (
          <div>
            <Card style={{ marginBottom: 24 }}>
              <h4 style={{ fontSize: 16, fontWeight: 800, color: BRAND.dark, margin: "0 0 8px 0" }}>Cumplimiento Normativo</h4>
              <p style={{ color: BRAND.gray500, fontSize: 13, margin: "0 0 24px 0" }}>Estado de cumplimiento bajo Ley 21.521 (Ley Fintech), Ley 18.010 (TMC) y Ley 19.913 (UAF)</p>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                {[
                  { ley: "Ley 21.521 - Ley Fintech", estado: "Cumpliendo", items: ["Registro CMF como plataforma de financiamiento colectivo", "NCG 502 - Inscripción y autorización", "Límites operacionales respetados", "Información al cliente conforme norma"], color: BRAND.green },
                  { ley: "Ley 18.010 - TMC", estado: "Cumpliendo", items: ["Tasas siempre bajo TMC vigente", "Certificado CMF marzo 2026 aplicado", "Cálculo transparente de intereses", "Sin cobros excesivos registrados"], color: BRAND.green },
                  { ley: "Ley 19.913 - Prevención LA/FT", estado: "Cumpliendo", items: ["KYC/AML para todos los usuarios", "Reporte a UAF de operaciones sospechosas", "Screening PEP y listas restrictivas", "Monitoreo continuo de transacciones"], color: BRAND.green },
                  { ley: "Ley 19.628 - Protección de Datos", estado: "En proceso", items: ["Consentimiento informado obtenido", "Bases de datos registradas", "Protocolos de seguridad implementados", "Derecho ARCO habilitado (en desarrollo)"], color: BRAND.yellow },
                ].map((item, i) => (
                  <div key={i} style={{ padding: 20, borderRadius: 12, border: `1px solid ${item.color}30`, background: item.color + "05" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                      <div style={{ fontSize: 14, fontWeight: 800, color: BRAND.dark }}>{item.ley}</div>
                      <Badge color={item.color} small>{item.estado}</Badge>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {item.items.map((sub, j) => (
                        <div key={j} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: BRAND.gray700 }}>
                          <span style={{ color: item.color }}><Icons.check /></span>
                          {sub}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <h4 style={{ fontSize: 14, fontWeight: 800, color: BRAND.dark, margin: "0 0 16px 0" }}>Reporte DICOM / Equifax</h4>
              <p style={{ color: BRAND.gray500, fontSize: 13, margin: "0 0 16px 0" }}>
                Casos de morosidad con reporte a boletín comercial conforme Ley 19.628 Art. 17
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {[
                  { id: "SOL-089", nombre: "J.P.L.", dias: 45, monto: 150000, estado: "Reportado a DICOM" },
                  { id: "SOL-134", nombre: "M.V.R.", dias: 38, monto: 80000, estado: "En cobranza prejudicial" },
                  { id: "SOL-201", nombre: "A.S.M.", dias: 62, monto: 120000, estado: "Reportado - Demanda preparada" },
                ].map((caso, i) => (
                  <div key={i} style={{
                    display: "grid", gridTemplateColumns: "auto 1fr auto auto auto",
                    gap: 16, alignItems: "center", padding: 12, borderRadius: 8,
                    background: BRAND.red + "05", border: `1px solid ${BRAND.red}20`,
                  }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: BRAND.gray500 }}>{caso.id}</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: BRAND.dark }}>{caso.nombre}</div>
                    <div style={{ fontSize: 12, color: BRAND.red, fontWeight: 700 }}>{caso.dias} días mora</div>
                    <div style={{ fontSize: 13, fontWeight: 800 }}>{formatCLP(caso.monto)}</div>
                    <Badge color={BRAND.red} small>{caso.estado}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================
// MAIN APP
// ============================================================
export default function SavIAApp() {
  const [vista, setVista] = useState("landing");
  const [activeView, setActiveView] = useState("solicitante");

  // LANDING
  if (vista === "landing") {
    return (
      <div style={{
        minHeight: "100vh",
        background: BRAND.cream,
        fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif",
        color: BRAND.dark,
        overflow: "hidden",
      }}>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&display=swap');
          @keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
          @keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
          @keyframes slideUp { from { opacity: 0; transform: translateY(30px); } to { opacity: 1; transform: translateY(0); } }
          @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
          * { box-sizing: border-box; margin: 0; padding: 0; }
        `}</style>

        {/* Nav */}
        <nav style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          padding: "20px 40px", position: "relative", zIndex: 10,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Icons.stairs />
            <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.02em" }}>scala</span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="secondary" size="sm" onClick={() => setVista("app")}>Iniciar Sesión</Button>
            <Button size="sm" onClick={() => setVista("app")}>Comenzar</Button>
          </div>
        </nav>

        {/* Hero */}
        <div style={{
          padding: "60px 40px 80px", textAlign: "center", position: "relative",
          animation: "slideUp 0.8s ease",
        }}>
          {/* Decorative elements */}
          <div style={{ position: "absolute", top: 20, left: "10%", width: 200, height: 200, borderRadius: "50%", background: BRAND.red + "08", filter: "blur(60px)" }}/>
          <div style={{ position: "absolute", bottom: 0, right: "15%", width: 300, height: 300, borderRadius: "50%", background: BRAND.red + "05", filter: "blur(80px)" }}/>

          <div style={{
            display: "inline-flex", alignItems: "center", gap: 8, padding: "8px 20px",
            background: BRAND.red + "10", borderRadius: 100, marginBottom: 24,
            fontSize: 13, fontWeight: 700, color: BRAND.red,
          }}>
            <Icons.brain /> Motor de Riesgo con Inteligencia Artificial
          </div>

          <h1 style={{
            fontSize: 64, fontWeight: 900, lineHeight: 1.05, maxWidth: 700, margin: "0 auto 20px",
            letterSpacing: "-0.03em", color: BRAND.dark,
          }}>
            Sav<span style={{ color: BRAND.red }}>IA</span>
          </h1>
          <p style={{
            fontSize: 20, color: BRAND.gray500, maxWidth: 600, margin: "0 auto 8px",
            fontWeight: 500, lineHeight: 1.5,
          }}>
            Microcréditos P2P inteligentes.
          </p>
          <p style={{
            fontSize: 16, color: BRAND.gray500, maxWidth: 520, margin: "0 auto 40px",
            lineHeight: 1.6,
          }}>
            Evaluamos más que tu historial crediticio. Analizamos tu comportamiento real para darte la oportunidad que mereces.
          </p>

          <div style={{ display: "flex", gap: 12, justifyContent: "center", marginBottom: 60 }}>
            <Button size="lg" onClick={() => setVista("app")}>Solicitar préstamo</Button>
            <Button size="lg" variant="dark" onClick={() => { setVista("app"); setActiveView("prestamista"); }}>Invertir como prestamista</Button>
          </div>

          {/* Feature cards */}
          <div style={{
            display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16,
            maxWidth: 900, margin: "0 auto",
            animation: "slideUp 0.8s ease 0.3s both",
          }}>
            {[
              { icon: <Icons.brain />, title: "Scoring SavIA", desc: "IA que analiza luz, agua, compras y más" },
              { icon: <Icons.shield />, title: "100% Regulado", desc: "Cumplimiento Ley Fintech y CMF" },
              { icon: <Icons.fingerprint />, title: "Biometría", desc: "Verificación facial, RUT y carnet" },
              { icon: <Icons.wallet />, title: "Hasta $200 USD", desc: "Préstamos rápidos a 30 días máx." },
            ].map((f, i) => (
              <div key={i} style={{
                background: BRAND.white, borderRadius: 16, padding: 24,
                border: `1px solid ${BRAND.gray200}`,
                textAlign: "left",
                transition: "all 0.2s",
              }}>
                <div style={{
                  width: 44, height: 44, borderRadius: 12, background: BRAND.red + "10",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: BRAND.red, marginBottom: 12,
                }}>{f.icon}</div>
                <div style={{ fontSize: 15, fontWeight: 800, color: BRAND.dark, marginBottom: 4 }}>{f.title}</div>
                <div style={{ fontSize: 13, color: BRAND.gray500, lineHeight: 1.4 }}>{f.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* How it works */}
        <div style={{ padding: "60px 40px", background: BRAND.white }}>
          <h2 style={{ fontSize: 32, fontWeight: 900, textAlign: "center", marginBottom: 8, letterSpacing: "-0.02em" }}>
            Cómo funciona SavIA
          </h2>
          <p style={{ textAlign: "center", color: BRAND.gray500, marginBottom: 48, fontSize: 15 }}>3 pasos simples</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24, maxWidth: 800, margin: "0 auto" }}>
            {[
              { step: "01", title: "Identifícate", desc: "Verificación biométrica, RUT y cédula de identidad. Proceso seguro y rápido conforme a la normativa KYC/AML." },
              { step: "02", title: "SavIA te evalúa", desc: "Nuestro motor de riesgo analiza tus pagos de servicios, comportamiento financiero, empleo y más. Sin discriminar." },
              { step: "03", title: "Recibe tu préstamo", desc: "Si eres aprobado, un prestamista financia tu solicitud. Tasas justas, siempre bajo la TMC legal." },
            ].map((s, i) => (
              <div key={i} style={{ textAlign: "center" }}>
                <div style={{
                  width: 56, height: 56, borderRadius: 16, background: BRAND.red,
                  color: BRAND.white, fontSize: 22, fontWeight: 900,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  margin: "0 auto 16px",
                }}>{s.step}</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: BRAND.dark, marginBottom: 8 }}>{s.title}</div>
                <div style={{ fontSize: 13, color: BRAND.gray500, lineHeight: 1.6 }}>{s.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: "32px 40px", textAlign: "center", fontSize: 12, color: BRAND.gray500, borderTop: `1px solid ${BRAND.gray200}` }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 8 }}>
            <Icons.stairs />
            <span style={{ fontSize: 16, fontWeight: 900, color: BRAND.dark }}>scala</span>
          </div>
          Scala SpA | Plataforma SavIA | Regulada bajo Ley 21.521 (Ley Fintech) | Fiscalizada por CMF Chile<br/>
          Tasas conforme Ley 18.010 - Siempre bajo la Tasa Máxima Convencional | Cumplimiento UAF Ley 19.913
        </div>
      </div>
    );
  }

  // APP
  return (
    <div style={{
      minHeight: "100vh",
      background: BRAND.cream,
      fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif",
      color: BRAND.dark,
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&display=swap');
        @keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: ${BRAND.gray300}; border-radius: 3px; }
      `}</style>

      {/* Top Bar */}
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "16px 32px", background: BRAND.white,
        borderBottom: `1px solid ${BRAND.gray200}`,
        position: "sticky", top: 0, zIndex: 100,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Icons.stairs />
          <div>
            <span style={{ fontSize: 18, fontWeight: 900, letterSpacing: "-0.02em" }}>Sav</span>
            <span style={{ fontSize: 18, fontWeight: 900, color: BRAND.red, letterSpacing: "-0.02em" }}>IA</span>
          </div>
          <span style={{ fontSize: 10, fontWeight: 700, color: BRAND.gray500, letterSpacing: "0.1em", textTransform: "uppercase", marginLeft: 8 }}>by scala</span>
        </div>

        <div style={{ display: "flex", gap: 4, background: BRAND.gray100, borderRadius: 12, padding: 4 }}>
          {[
            { id: "solicitante", label: "Solicitante", icon: <Icons.user /> },
            { id: "prestamista", label: "Prestamista", icon: <Icons.wallet /> },
            { id: "admin", label: "Scala Admin", icon: <Icons.settings /> },
          ].map(v => (
            <button key={v.id} onClick={() => setActiveView(v.id)} style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "8px 16px", borderRadius: 10, border: "none",
              background: activeView === v.id ? BRAND.white : "transparent",
              color: activeView === v.id ? BRAND.red : BRAND.gray500,
              fontWeight: 700, fontSize: 12, cursor: "pointer", fontFamily: "inherit",
              boxShadow: activeView === v.id ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
              transition: "all 0.2s",
            }}>
              {v.icon} {v.label}
            </button>
          ))}
        </div>

        <Button variant="ghost" size="sm" onClick={() => setVista("landing")}>
          <Icons.home /> Inicio
        </Button>
      </div>

      {/* Content */}
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 32px" }}>
        {/* View Title */}
        <div style={{ marginBottom: 28 }}>
          <h2 style={{ fontSize: 28, fontWeight: 900, color: BRAND.dark, letterSpacing: "-0.02em", margin: 0 }}>
            {activeView === "solicitante" ? "Portal del Solicitante" :
             activeView === "prestamista" ? "Portal del Prestamista" :
             "Panel de Administración Scala"}
          </h2>
          <p style={{ color: BRAND.gray500, fontSize: 14, margin: "4px 0 0 0" }}>
            {activeView === "solicitante" ? "Solicita tu microcrédito y deja que SavIA evalúe tu perfil" :
             activeView === "prestamista" ? "Invierte en microcréditos evaluados por inteligencia artificial" :
             "Gestión integral de la plataforma, compliance y behavioral analytics"}
          </p>
        </div>

        {activeView === "solicitante" && <VistaSolicitante />}
        {activeView === "prestamista" && <VistaPrestamista />}
        {activeView === "admin" && <VistaAdmin />}
      </div>

      {/* Footer */}
      <div style={{
        padding: "20px 32px", textAlign: "center", fontSize: 11, color: BRAND.gray500,
        borderTop: `1px solid ${BRAND.gray200}`, marginTop: 40,
      }}>
        Scala SpA | SavIA v0.1.0 MVP | Regulado CMF Chile - Ley 21.521 | TMC conforme Ley 18.010 | Cumplimiento UAF Ley 19.913 | Datos protegidos Ley 19.628
      </div>
    </div>
  );
}
