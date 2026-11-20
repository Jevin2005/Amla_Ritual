import styles from "./site-loading.module.css";

export function BotanicalLoadingMark() {
  return <span className={styles.emblem} aria-hidden="true">
    <svg className={styles.artwork} viewBox="0 0 160 160" fill="none" focusable="false">
      <circle className={styles.ringTrack} cx="80" cy="80" r="70" />
      <g className={styles.orbit}>
        <circle className={styles.ringArc} cx="80" cy="80" r="70" pathLength="100" />
      </g>
      <g className={styles.sprig}>
        <path className={styles.stem} d="M80 127V65" />
        {/* Local (0, 0) is both the leaf base and its fixed stem junction. */}
        <g transform="translate(80 108)">
          <g className={styles.petalGroup}>
            <path className={styles.petal} d="M0 0C-20 2-36-13-39-32C-17-30-2-17 0 0Z" />
            <path className={styles.vein} d="M0 0C-10-10-20-19-31-26" />
          </g>
        </g>
        <g transform="translate(80 108) scale(-1 1)">
          <g className={styles.petalGroup}>
            <path className={styles.petal} d="M0 0C-20 2-36-13-39-32C-17-30-2-17 0 0Z" />
            <path className={styles.vein} d="M0 0C-10-10-20-19-31-26" />
          </g>
        </g>
        <g transform="translate(80 85)">
          <g className={`${styles.petalGroup} ${styles.upperLeaf}`}>
            <path className={styles.petal} d="M0 0C-18 0-29-13-31-30C-13-27-1-13 0 0Z" />
            <path className={styles.vein} d="M0 0C-7-10-16-18-24-24" />
          </g>
        </g>
        <g transform="translate(80 85) scale(-1 1)">
          <g className={`${styles.petalGroup} ${styles.upperLeaf}`}>
            <path className={styles.petal} d="M0 0C-18 0-29-13-31-30C-13-27-1-13 0 0Z" />
            <path className={styles.vein} d="M0 0C-7-10-16-18-24-24" />
          </g>
        </g>
        <g transform="translate(80 65)">
          <g className={`${styles.petalGroup} ${styles.crownLeaf}`}>
            <path className={styles.petal} d="M0 0C-15-11-13-26 0-37C13-26 15-11 0 0Z" />
            <path className={styles.vein} d="M0 0V-28" />
          </g>
        </g>
      </g>
    </svg>
  </span>;
}

export function LoadingIndicator({ label = "Preparing your ritual…", page = false }: { label?: string; page?: boolean }) {
  return (
    <div className={page ? styles.page : styles.indicator} data-page-pending="" role="status" aria-live="polite" aria-atomic="true">
      <BotanicalLoadingMark />
      <span className={styles.srOnly}>{label}</span>
    </div>
  );
}
