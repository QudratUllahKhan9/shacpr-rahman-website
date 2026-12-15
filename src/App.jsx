import { useState, useEffect, useCallback } from "react";
import "./App.css";

const BACKEND_URL = "https://shacpr-rahman-backend.vercel.app";

function formatCertDate(dateInput) {
  if (!dateInput) return "";
  const str = String(dateInput).trim();

  if (/^\d{2}-[A-Z]{3}-\d{4}$/i.test(str)) {
    return str.toUpperCase();
  }

  const datePart = str.slice(0, 10);
  const [year, month, day] = datePart.split("-");
  if (!year || !month || !day) return str;

  const months = [
    "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
    "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
  ];
  const monthIdx = parseInt(month, 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return str;

  return `${String(day).padStart(2, "0")}-${months[monthIdx]}-${year}`;
}

// ---------------------------------------------------------------------------
// ONE record prints FOUR documents, and each document has its OWN course name,
// so every QR has to say WHICH document was scanned:
//
//   ?id=112290&c=1  page 1 · red certificate     -> courseRed1
//   ?id=112290&c=2  page 2 · red certificate     -> courseRed2
//   ?id=112290&c=3  page 3 · blue BLS card       -> courseBlue
//   ?id=112290&c=4  page 4 · yellow HSFA card    -> courseYellow
//
// `page=red1|red2|blue|yellow` is accepted as an alias. When the key is
// missing (old printed QR codes) the record's own courseName is shown.
const PAGE_KEYS = ["red1", "red2", "blue", "yellow"];

const PAGE_NUM = { red1: "1", red2: "2", blue: "3", yellow: "4" };

const PAGE_ALIASES = {
  red1: ["red1", "1", "p1", "cert1", "cert-1", "red"],
  red2: ["red2", "2", "p2", "cert2", "cert-2"],
  blue: ["blue", "3", "p3", "bls", "card1", "card-1"],
  yellow: ["yellow", "4", "p4", "hsfa", "card2", "card-2"],
};

// every backend field name accepted for a page's course
const PAGE_FIELDS = {
  red1: ["courseRed1", "course1", "courseName1", "courseNameRed1"],
  red2: ["courseRed2", "course2", "courseName2", "courseNameRed2"],
  blue: ["courseBlue", "course3", "courseName3", "courseNameBlue"],
  yellow: ["courseYellow", "course4", "courseName4", "courseNameYellow"],
};

// used only when the record has no per-page value
const PAGE_DEFAULTS = {
  red1: "SHA BLS PROVIDER",
  red2: "SHA HSFA CPR AED COURSE",
  blue: "SHA BLS Provider",
  yellow: "SHA HSFA CPR AED COURSE",
};

const isHsfaName = (v) =>
  /hsfa|heartsaver|heart\s*saver|first\s*aid/i.test(v || "");

const isBlsName = (v) => /\bbls\b/i.test(v || "");

const ID_SUFFIX = { bls: "-BLS", hsfa: "-HSFA" };

const CERT_LABEL = {
  hsfa: "SHA HSFA CPR AED COURSE",
  bls: "SHA BLS Provider",
};

const CERT_DOCS = {
  hsfa: "Certificate (Red) — 2nd · Heartsaver First Aid Card (Yellow)",
  bls: "Certificate (Red) · BLS Provider Card (Blue)",
};

const CERT_DEFAULT_COURSE = {
  hsfa: "SHA HSFA CPR AED COURSE",
  bls: "SHA BLS PROVIDER",
};

const cleanBaseId = (v) => String(v || "").trim().replace(/-(BLS|HSFA)$/i, "");

const kindOfId = (v) => {
  const s = String(v || "").trim();
  if (/-HSFA$/i.test(s)) return "hsfa";
  if (/-BLS$/i.test(s)) return "bls";
  return "";
};

const kindFromPageKey = (pageKey) => {
  if (pageKey === "red2" || pageKey === "yellow") return "hsfa";
  if (pageKey === "red1" || pageKey === "blue") return "bls";
  return "";
};

const idForKind = (item, kind) => {
  const own = kind === "hsfa" ? item?.eCertificateIDHsfa : item?.eCertificateIDBls;
  if (typeof own === "string" && own.trim()) return own.trim();
  const base = cleanBaseId(item?.eCertificateID);
  return base ? base + ID_SUFFIX[kind] : "";
};

function resolvePageKey(raw) {
  const value = String(raw || "").trim().toLowerCase();
  if (!value) return "";
  for (const key of PAGE_KEYS) {
    if (PAGE_ALIASES[key].includes(value)) return key;
  }
  return "";
}

function pageCoursesOf(item) {
  const out = {};
  const list = Array.isArray(item?.courses) ? item.courses : [];
  PAGE_KEYS.forEach((key, idx) => {
    let value = "";
    for (const field of PAGE_FIELDS[key]) {
      const candidate = item?.[field];
      if (typeof candidate === "string" && candidate.trim()) {
        value = candidate.trim();
        break;
      }
    }
    if (!value && typeof list[idx] === "string" && list[idx].trim()) {
      value = list[idx].trim();
    }
    out[key] = value;
  });
  return out;
}

// The course THIS document must show. pageKey comes from the scanned QR.
export function courseForScannedPage(item, pageKey) {
  if (!item) return "";
  const main = String(item.courseName || "").trim();
  if (!pageKey) return main || PAGE_DEFAULTS.red1;

  const own = pageCoursesOf(item)[pageKey];
  if (own) return own;

  if (pageKey === "red1") return main || PAGE_DEFAULTS.red1;
  if (pageKey === "red2") {
    return isHsfaName(main) ? "SHA BLS PROVIDER" : PAGE_DEFAULTS.red2;
  }
  return PAGE_DEFAULTS[pageKey];
}

function HeartBrandLogo({
  enTitle,
  arTitle,
  enColor = "#1a3668",
  arColor = "#1a3668",
  variant = "default",
}) {
  const isFooterTop = variant === "footer-top";
  const isFooterWhite = variant === "footer-white";

  return (
    <div
      className={`sha-logo-wrap ${isFooterTop ? "sha-logo-footer-top" : ""} ${
        isFooterWhite ? "sha-logo-footer-white" : ""
      }`}
    >
      <svg
        className="sha-heart-svg"
        viewBox="0 0 76 62"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M38 56C38 56 9 38.2 9 19.2C9 11.4 15.2 5 22.9 5C28.4 5 33.2 8.2 35.6 12.8L38 16.5L40.4 12.8C42.8 8.2 47.6 5 53.1 5C60.8 5 67 11.4 67 19.2C67 38.2 38 56 38 56Z"
          stroke="#e31e24"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path
          d="M38 49C38 49 16 34.5 16 20C16 14.5 20.2 10.5 25.2 10.5C29.2 10.5 32.8 13 34.8 16.4"
          stroke="#e31e24"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M27.5 31C27.5 26 27.8 21.5 28.4 18"
          stroke="#15803d"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M28.4 18C25.5 15.5 22.5 15.5 20 17M28.4 18C26.2 14.2 23.5 13 21 13.5M28.4 18C31.2 15.2 34.2 15.2 36.5 16.8M28.4 18C30.8 14.2 33.4 13.2 35.8 13.8"
          stroke="#15803d"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path
          d="M11 31H24L27.5 23L33.5 41L38.5 25L42.5 31H64"
          stroke={isFooterTop ? "#1d4ed8" : "#e31e24"}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="sha-logo-labels">
        <span className="sha-en-text" style={{ color: enColor }}>
          {enTitle}
        </span>
        <span className="sha-ar-text" style={{ color: arColor }}>
          {arTitle}
        </span>
      </div>
    </div>
  );
}

const MailIcon = ({ color = "#22c55e", size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2"
    aria-hidden="true"
  >
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="M22 6L12 13L2 6" />
  </svg>
);

const PhoneIcon = ({ color = "#22c55e", size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2"
    aria-hidden="true"
  >
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
);

const BellIcon = () => (
  <svg width="16" height="17" viewBox="0 0 24 24" fill="#1e293b" aria-hidden="true">
    <path d="M12 22c1.1 0 2-.9 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z" />
  </svg>
);

const SearchIcon = () => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#1e293b"
    strokeWidth="2.4"
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
  </svg>
);

const ArrowRightIcon = () => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#111827"
    strokeWidth="2.3"
    aria-hidden="true"
  >
    <path
      d="M5 12h14M13 6l6 6-6 6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

function mapOneCertificate(item, kind) {
  if (!item) return null;
  const id = idForKind(item, kind);
  if (!id) return null;
  const perPage = pageCoursesOf(item);
  const course =
    (kind === "hsfa" ? perPage.red2 || perPage.yellow : perPage.red1 || perPage.blue) ||
    (typeof item.courseName === "string" && item.courseName.trim()
      ? isHsfaName(item.courseName) === (kind === "hsfa")
        ? item.courseName.trim()
        : ""
      : "") ||
    CERT_DEFAULT_COURSE[kind];

  return {
    kind,
    label: CERT_LABEL[kind],
    eCertificateID: id,
    courseName: course,
    documents: CERT_DOCS[kind],
    holderName:
      item.holderName ||
      item.participantName ||
      item.studentName ||
      item.fullName ||
      item.name ||
      "",
    trainingCenter:
      item.trainingCenter ||
      item.centerName ||
      item.center ||
      item.organization ||
      "",
    validFrom: formatCertDate(
      item.validFrom || item.issueDate || item.issuedDate || item.fromDate || ""
    ),
    expiryDate: formatCertDate(
      item.expiryDate || item.validUntil || item.validTo || item.expireDate || ""
    ),
    status: item.status || (item.active === false ? "Inactive" : "Active"),
    registrationId: item.registrationId || item.regId || "",
    raw: item,
  };
}

function inferCertificateKind(entry, fallbackItem) {
  const explicitKind = String(entry?.kind || entry?.type || entry?.certType || "")
    .trim()
    .toLowerCase();
  if (explicitKind === "hsfa" || explicitKind === "bls") {
    return explicitKind;
  }

  const fromId = kindOfId(entry?.eCertificateID || fallbackItem?.eCertificateID);
  if (fromId) return fromId;

  const courseText =
    entry?.courseName ||
    entry?.label ||
    fallbackItem?.courseName ||
    "";
  if (isHsfaName(courseText)) return "hsfa";
  if (isBlsName(courseText)) return "bls";

  return "";
}

// Always returns AT MOST ONE certificate matching the requested ID / kind.
function mapSingleCertificate(payload, requestedId = "", requestedPageKey = "") {
  const item =
    payload?.certificate ||
    payload?.data ||
    (Array.isArray(payload) ? payload[0] : payload);

  const list = Array.isArray(payload?.certificates)
    ? payload.certificates
    : Array.isArray(payload)
      ? payload
      : null;

  const targetId = String(requestedId || "").trim().toLowerCase();
  const explicitKindFromId = kindOfId(requestedId);
  const explicitKindFromPage = kindFromPageKey(requestedPageKey);

  let mappedList = [];

  if (list && list.length) {
    mappedList = list
      .map((entry) => {
        const merged = { ...item, ...entry };
        const kind = inferCertificateKind(entry, merged) || "bls";
        const mapped = mapOneCertificate(merged, kind);
        if (mapped && entry.courseName) mapped.courseName = entry.courseName;
        if (mapped && Array.isArray(entry.documents)) {
          mapped.documents = entry.documents.join(" · ");
        }
        return mapped;
      })
      .filter(Boolean);
  } else if (item && typeof item === "object") {
    const singleKind =
      explicitKindFromId ||
      explicitKindFromPage ||
      inferCertificateKind(item, item) ||
      "bls";

    const one = mapOneCertificate(item, singleKind);
    mappedList = one ? [one] : [];
  }

  if (!mappedList.length) return [];

  if (targetId) {
    const exactMatch = mappedList.find(
      (c) => String(c.eCertificateID || "").trim().toLowerCase() === targetId
    );
    if (exactMatch) return [exactMatch];
  }

  const desiredKind = explicitKindFromId || explicitKindFromPage;
  if (desiredKind) {
    const kindMatch = mappedList.find((c) => c.kind === desiredKind);
    if (kindMatch) return [kindMatch];
  }

  // Never show both certificates together; return only the first match.
  return [mappedList[0]];
}

export default function App() {
  const [certId, setCertId] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const [language, setLanguage] = useState("English");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pageKey, setPageKey] = useState("");

  const loadCertificateById = useCallback(async (idValue, pageArg) => {
    const trimmedId = String(idValue || "").trim();
    const nextPageKey = resolvePageKey(pageArg);
    if (pageArg !== undefined) setPageKey(nextPageKey);
    if (!trimmedId) {
      setSearchMessage("Please enter an eCertificate ID.");
      return;
    }

    setLoading(true);
    setSearchMessage("");

    try {
      const nextUrl = `/Certificates/VerifyECertifictae?id=${encodeURIComponent(
        trimmedId
      )}${nextPageKey ? `&c=${PAGE_NUM[nextPageKey]}` : ""}`;
      if (window.location.pathname + window.location.search !== nextUrl) {
        window.history.pushState({}, "", nextUrl);
      }
    } catch {
      // Ignore history API restrictions
    }

    const endpoints = [
      `${BACKEND_URL}/api/certificates/${encodeURIComponent(trimmedId)}`,
      `${BACKEND_URL}/api/certificates/verify/${encodeURIComponent(trimmedId)}`,
      `${BACKEND_URL}/api/verify?id=${encodeURIComponent(trimmedId)}`,
      `${BACKEND_URL}/Certificates/VerifyECertifictae?id=${encodeURIComponent(
        trimmedId
      )}`,
    ];

    let resolved = null;

    for (const url of endpoints) {
      try {
        const response = await fetch(url, {
          headers: { Accept: "application/json" },
        });
        if (!response.ok) continue;

        const cType = response.headers.get("content-type") || "";
        if (!cType.includes("application/json")) continue;

        const json = await response.json();
        if (json?.success === false) continue;

        const mapped = mapSingleCertificate(json, trimmedId, nextPageKey);
        if (mapped.length && mapped.some((c) => c.holderName || c.courseName)) {
          resolved = mapped;
          break;
        }
      } catch {
        // Try next endpoint
      }
    }

    setLoading(false);

    if (resolved) {
      setResults(resolved);
      setSearchMessage("");
    } else {
      setResults([]);
      setSearchMessage(`No certificate found for "${trimmedId}".`);
    }
  }, []);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const queryId =
      searchParams.get("id") ||
      searchParams.get("certId") ||
      searchParams.get("certificateId");
    const queryPage =
      searchParams.get("c") ||
      searchParams.get("page") ||
      searchParams.get("doc") ||
      "";

    if (queryId) {
      setCertId(queryId);
      setPageKey(resolvePageKey(queryPage));
      loadCertificateById(queryId, queryPage);
    }
  }, [loadCertificateById]);

  const handleVerify = (e) => {
    e.preventDefault();
    loadCertificateById(certId, PAGE_NUM[pageKey] || "");
  };

  return (
    <div className="portal-wrapper">
      {/* 1. Desktop Top Utility Bar (Hidden on Mobile) */}
      <div className="top-bar">
        <div className="inner-container top-bar-flex">
          <div className="top-bar-left">
            <a href="mailto:cprregistration@sha.org.sa" className="top-bar-item">
              <MailIcon color="#22c55e" size={14} />
              <span>cprregistration@sha.org.sa</span>
            </a>
            <span className="top-bar-sep">|</span>
            <a href="tel:+966920000742" className="top-bar-item">
              <PhoneIcon color="#22c55e" size={14} />
              <span>+966 92 000 0742</span>
            </a>
          </div>

          <a href="#administration" className="top-admin">
            Administration
          </a>
        </div>
      </div>

      {/* 2. Hero Banner + Responsive Navbar */}
      <section className="hero-banner-section">
        <div className="hero-dark-overlay">
          <div className="inner-container navbar-holder">
            <header className="white-navbar">
              <a href="#top" className="navbar-brand-link">
                <HeartBrandLogo
                  enTitle="National Life Support Committee"
                  arTitle="اللجنة الوطنية لدعم الحياة"
                  enColor="#1a3668"
                  arColor="#1a3668"
                />
              </a>

              {/* Desktop Menu */}
              <nav className="navbar-menu" aria-label="Main Menu">
                <a href="#home">Home</a>
                <a href="#courses">Courses</a>
                <a href="#hybrid-courses">Hybrid Courses</a>
                <a href="#training-centers">Training Centers</a>
                <a href="#about">About Us</a>
                <a href="#register">Register</a>
                <a href="#login">Login</a>
              </nav>

              {/* Desktop Right Controls */}
              <div className="navbar-controls">
                <select
                  aria-label="Language"
                  className="language-dropdown"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  <option value="English">English</option>
                  <option value="Arabic">العربية</option>
                </select>

                <button
                  type="button"
                  className="nav-icon-btn bell-wrapper"
                  aria-label="Notifications"
                >
                  <BellIcon />
                  <span className="bell-badge">0</span>
                  <span className="bell-plus">+</span>
                </button>

                <button
                  type="button"
                  className="nav-icon-btn search-trigger"
                  aria-label="Search Certificate"
                  onClick={() => document.getElementById("ecert-input")?.focus()}
                >
                  <SearchIcon />
                </button>
              </div>

              {/* Mobile Hamburger Button */}
              <button
                type="button"
                className="mobile-hamburger-btn"
                aria-label="Toggle Menu"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
              >
                <span />
                <span />
                <span />
              </button>
            </header>

            {/* Mobile Dropdown Drawer */}
            {mobileMenuOpen && (
              <div className="mobile-nav-drawer">
                <a href="#home" onClick={() => setMobileMenuOpen(false)}>Home</a>
                <a href="#courses" onClick={() => setMobileMenuOpen(false)}>Courses</a>
                <a href="#hybrid-courses" onClick={() => setMobileMenuOpen(false)}>Hybrid Courses</a>
                <a href="#training-centers" onClick={() => setMobileMenuOpen(false)}>Training Centers</a>
                <a href="#about" onClick={() => setMobileMenuOpen(false)}>About Us</a>
                <a href="#register" onClick={() => setMobileMenuOpen(false)}>Register</a>
                <a href="#login" onClick={() => setMobileMenuOpen(false)}>Login</a>
                <a href="#administration" onClick={() => setMobileMenuOpen(false)}>Administration</a>
              </div>
            )}
          </div>

          {/* Center Hero Heading */}
          <div className="inner-container hero-title-block">
            <h1>Search Participant Details</h1>
            <div className="hero-breadcrumb desktop-breadcrumb">
              <a href="#home">Home</a>
              <span className="crumb-slash">/</span>
              <span className="crumb-current">Search Participant Details</span>
            </div>
          </div>
        </div>

        {/* Mobile Grey Breadcrumb Strip */}
        <div className="mobile-breadcrumb-strip">
          <a href="#home">Home</a>
          <span className="crumb-slash">/</span>
          <span className="crumb-current">Search Participant Details</span>
        </div>
      </section>

      {/* 3. White Content Area with Certificate Details Card */}
      <main className="main-content-area">
        <div className="inner-container">
          <div className="details-card">
            <h2 className="details-heading">Certificate Details</h2>
            <div className="details-line" />

            {loading && (
              <div
                className="verify-alert"
                style={{
                  backgroundColor: "#f0f9ff",
                  borderLeftColor: "#0284c7",
                  color: "#0369a1",
                }}
              >
                Loading certificate details...
              </div>
            )}

            {!loading && searchMessage && (
              <div className="verify-alert">{searchMessage}</div>
            )}

            {!loading && results.length > 0 && (
              <div className="cert-results">
                {results.map((cert, index) => (
                  <div
                    className="details-table cert-result"
                    key={cert.eCertificateID || index}
                  >
                    <div
                      className="cert-result-head"
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "6px 12px",
                        alignItems: "baseline",
                        padding: "10px 0 8px",
                        borderBottom: "1px solid #e5e7eb",
                        marginBottom: "6px",
                      }}
                    >
                      <span
                        style={{
                          background: cert.kind === "hsfa" ? "#fef9c3" : "#e0f2fe",
                          color: "#0f172a",
                          borderRadius: "999px",
                          padding: "2px 10px",
                          fontSize: "12px",
                          fontWeight: 600,
                        }}
                      >
                        {cert.label}
                      </span>
                      <span style={{ marginLeft: "auto", fontSize: "13px" }}>
                        eCertificate ID:&nbsp;
                        <strong style={{ fontFamily: "monospace" }}>
                          {cert.eCertificateID}
                        </strong>
                      </span>
                    </div>

                    <div className="details-row">
                      <span className="details-label">Certificate Holder Name:</span>
                      <span className="details-value">{cert.holderName}</span>
                    </div>
                    <div className="details-row">
                      <span className="details-label">Course Name:</span>
                      <span className="details-value">{cert.courseName}</span>
                    </div>
                    <div className="details-row">
                      <span className="details-label">Document(s):</span>
                      <span className="details-value">{cert.documents}</span>
                    </div>
                    <div className="details-row">
                      <span className="details-label">Training Center:</span>
                      <span className="details-value">{cert.trainingCenter}</span>
                    </div>
                    <div className="details-row">
                      <span className="details-label">Certificate Valid From:</span>
                      <span className="details-value">{cert.validFrom}</span>
                    </div>
                    <div className="details-row">
                      <span className="details-label">Certificate Expiry Date:</span>
                      <span className="details-value">{cert.expiryDate}</span>
                    </div>
                    <div className="details-row">
                      <span className="details-label">Certificate Status:</span>
                      <span className="details-value">{cert.status}</span>
                    </div>
                    {cert.registrationId && (
                      <div className="details-row">
                        <span className="details-label">Registration ID:</span>
                        <span className="details-value">{cert.registrationId}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* 4. Dark Teal Footer */}
      <footer className="portal-footer">
        <div className="inner-container footer-columns">
          {/* Column 1: About Us */}
          <div className="footer-col footer-col-about">
            <div className="footer-top-logo">
              <HeartBrandLogo
                enTitle="National Life Support Committee"
                arTitle="اللجنة الوطنية لدعم الحياة"
                enColor="#123a5c"
                arColor="#123a5c"
                variant="footer-top"
              />
            </div>

            <h3 className="footer-col-title">About Us</h3>
            <p className="footer-paragraph">
              The Saudi Heart Association, hereafter called “The Association” is
              recognized at its premises and may have more chapters in other
              locations if needed.
            </p>
            <p className="footer-paragraph">
              The progression and development of the scientific thinking in the
              speciality of the Association.
            </p>

            <div className="footer-white-sha-card">
              <HeartBrandLogo
                enTitle="Saudi Heart Association"
                arTitle="جمعية القلب السعودية"
                enColor="#254e9b"
                arColor="#254e9b"
                variant="footer-white"
              />
            </div>

            <div className="read-more-wrap">
              <a href="#read-more" className="footer-read-more">
                Read More
              </a>
            </div>
          </div>

          {/* Column 2: Popular Courses */}
          <div className="footer-col">
            <h3 className="footer-col-title">Popular Courses</h3>
            <ul className="footer-links-list">
              <li>
                <a href="#bls">SHA BLS Provider</a>
              </li>
              <li>
                <a href="#acls">SHA ACLS Provider</a>
              </li>
              <li>
                <a href="#pals">SHA PALS Provider</a>
              </li>
              <li>
                <a href="#nrp">SHA NRP Provider</a>
              </li>
              <li>
                <a href="#hsfa">SHA HSFA CPR AED</a>
              </li>
            </ul>
          </div>

          {/* Column 3: Quick Links + Contact Us + Support */}
          <div className="footer-col">
            <h3 className="footer-col-title">Quick Links</h3>
            <ul className="footer-links-list">
              <li>
                <a href="#home">Home</a>
              </li>
              <li>
                <a href="#courses">Courses</a>
              </li>
              <li>
                <a href="#online-courses">Online Courses</a>
              </li>
              <li>
                <a href="#training-centers">Training Centers</a>
              </li>
              <li>
                <a href="#become-center">Become Training Center</a>
              </li>
              <li>
                <a href="#old-cpr">Browse for old cpr website</a>
              </li>
              <li>
                <a href="#instructors">For Instructors and Coordinator</a>
              </li>
              <li>
                <a href="#rieh">RIEH Course</a>
              </li>
            </ul>

            <div className="footer-mid-headings">
              <a href="#contact" className="footer-big-link">
                Contact Us
              </a>
              <a href="#support" className="footer-support-link">
                Support
              </a>
            </div>
          </div>

          {/* Column 4: Quick Help, Location, Call Us & Search E-Certificate */}
          <div className="footer-col footer-col-right">
            <div>
              <h3 className="footer-col-title">Quick Help</h3>

              <div className="quick-help-entry">
                <div className="quick-help-role">CPR Chairman</div>
                <a
                  href="mailto:cprchairman@sha.org.sa"
                  className="quick-help-mail"
                >
                  <MailIcon color="#ffffff" size={14} />
                  <span>cprchairman@sha.org.sa</span>
                </a>
              </div>

              <div className="quick-help-entry">
                <div className="quick-help-role">CPR Registration</div>
                <a
                  href="mailto:cprregistration@sha.org.sa"
                  className="quick-help-mail"
                >
                  <MailIcon color="#ffffff" size={14} />
                  <span>cprregistration@sha.org.sa</span>
                </a>
              </div>

              <div className="quick-help-entry">
                <div className="quick-help-role">CPR Operation</div>
                <a
                  href="mailto:cproperation@sha.org.sa"
                  className="quick-help-mail"
                >
                  <MailIcon color="#ffffff" size={14} />
                  <span>cproperation@sha.org.sa</span>
                </a>
              </div>

              <div className="quick-help-entry">
                <div className="quick-help-role">CPR Events</div>
                <a
                  href="mailto:cprevents@sha.org.sa"
                  className="quick-help-mail"
                >
                  <MailIcon color="#ffffff" size={14} />
                  <span>cprevents@sha.org.sa</span>
                </a>
              </div>

              <div className="quick-help-entry">
                <div className="quick-help-role">CPR Help Desk</div>
                <a
                  href="mailto:cprhelpdesk@sha.org.sa"
                  className="quick-help-mail"
                >
                  <MailIcon color="#ffffff" size={14} />
                  <span>cprhelpdesk@sha.org.sa</span>
                </a>
              </div>
            </div>

            <div className="footer-sub-section">
              <h4 className="footer-sub-title">Location</h4>
              <p className="footer-paragraph no-margin">
                &quot;Az Zahra, MPQM+839، Al Hanouf Building, Al Ihsa Street,
                Al Malaz, Riyadh 12811 &quot;
              </p>
            </div>

            <div className="footer-sub-section">
              <h4 className="footer-sub-title">Call Us</h4>
              <p className="footer-call-number">+966 92 000 0742</p>
            </div>

            <div className="footer-sub-section">
              <h3 className="footer-col-title">Search E-Certificate</h3>
              <p className="footer-paragraph">
                Enter the eCertificate ID in the box and click on verify button
                to verify your certificate
              </p>

              <form className="ecert-form-box" onSubmit={handleVerify}>
                <input
                  id="ecert-input"
                  type="text"
                  className="ecert-field"
                  placeholder="Enter eCertificate ID"
                  value={certId}
                  onChange={(e) => setCertId(e.target.value)}
                />
                <button
                  type="submit"
                  className="ecert-submit-btn"
                  disabled={loading}
                >
                  <span>{loading ? "VERIFYING..." : "VERIFY"}</span>
                  <ArrowRightIcon />
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Line */}
        <div className="inner-container footer-bottom-bar">
          <div className="footer-divider-line" />
          <div className="copyright-row">
            <span>Copyright © 2026 Saudi Heart Association</span>
            <strong>Powered &amp; Owned By Konoz Retaj IT</strong>
            <span className="konoz-logo-mark" aria-label="Konoz Retaj IT">
              <svg width="28" height="24" viewBox="0 0 36 30" fill="none">
                <path
                  d="M4 4L14 15L4 26"
                  stroke="#14b8a6"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M15 4L25 15L15 26"
                  stroke="#0d9488"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="konoz-text">KONOZ RETAJ</span>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
