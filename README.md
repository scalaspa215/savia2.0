# SavIA by Scala

> Motor de Riesgo Inteligente para Microcréditos P2P

![Scala](https://img.shields.io/badge/Scala_SpA-SavIA-E23B2F?style=for-the-badge)
![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=for-the-badge&logo=vite)
![License](https://img.shields.io/badge/License-Proprietary-red?style=for-the-badge)

## Descripción

**SavIA** es una plataforma de microcréditos peer-to-peer que utiliza inteligencia artificial para evaluar el riesgo crediticio de manera integral e inclusiva. A diferencia del scoring tradicional basado únicamente en historial bancario, SavIA analiza múltiples dimensiones del comportamiento financiero del solicitante.

## Motor de Riesgo SavIA

El scoring evalúa 6 dimensiones ponderadas:

| Dimensión | Peso | Variables |
|-----------|------|-----------|
| Verificación de Identidad | 15% | RUT, biometría facial, cédula, domicilio |
| Servicios Básicos | 20% | Pagos de luz, agua, internet, gas |
| Comportamiento Financiero | 25% | Ratio ingreso/gasto, cuenta bancaria, morosidad |
| Estabilidad Laboral | 15% | Tipo empleo, antigüedad, contrato, cotizaciones |
| Red Social | 10% | Referencias, comunidad, redes sociales |
| Historial Plataforma | 15% | Préstamos anteriores, tasa de repago |

## Cumplimiento Normativo

- **Ley 21.521** (Ley Fintech) — Registro CMF como plataforma de financiamiento colectivo
- **Ley 18.010** — Tasas siempre bajo la Tasa Máxima Convencional (TMC) vigente
- **Ley 19.913** — KYC/AML, reporte UAF, screening PEP
- **Ley 19.628** — Protección de datos personales
- **Ley 19.799** — Firma electrónica avanzada

## Vistas de la Plataforma

1. **Portal del Solicitante** — Flujo completo de solicitud con verificación KYC
2. **Portal del Prestamista** — Oportunidades de inversión y gestión de cartera
3. **Panel Admin Scala** — Dashboard, analytics comportamental y compliance

## Tech Stack

- **Frontend:** React 18 + Vite 5
- **Deploy:** Netlify
- **Diseño:** Custom Design System (DM Sans)

## Instalación Local

```bash
# Clonar el repositorio
git clone https://github.com/TU_USUARIO/savia-scala.git
cd savia-scala

# Instalar dependencias
npm install

# Iniciar servidor de desarrollo
npm run dev

# Build para producción
npm run build
```

## Estructura del Proyecto

```
savia-scala/
├── public/
│   └── favicon.svg
├── src/
│   ├── App.jsx          # Aplicación principal
│   ├── main.jsx         # Entry point
│   └── index.css        # Estilos globales
├── index.html
├── package.json
├── vite.config.js
├── netlify.toml         # Configuración Netlify
└── README.md
```

## Parámetros de Negocio

| Parámetro | Valor |
|-----------|-------|
| Monto máximo | ~$200 USD ($190.000 CLP) |
| Plazo máximo | 30 días |
| Comisión Scala | 2.5% sobre monto operación |
| TMC referencial | 3.16% mensual |
| Score mínimo aprobación | 45/100 |

---

**Scala SpA** — Santiago, Chile  
Regulado por CMF Chile bajo Ley 21.521 (Ley Fintech)  
Confidencial — Todos los derechos reservados © 2026
