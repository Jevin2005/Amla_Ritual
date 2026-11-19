import styles from "./site-loading.module.css";

export function BotanicalLoadingMark() {
  return <span className={styles.emblem} aria-hidden="true">
    <span className={styles.orbit} />
    <svg className={styles.leaf} viewBox="0 0 100 120" fill="none">
      <path className={styles.stem} d="M50 108V29M50 87 25 65M50 72l26-24M50 54 31 36" />
      <path className={styles.petal} d="M50 39C33 28 40 13 50 5c11 12 15 24 0 34Z" />
      <path className={styles.petal} d="M46 59C21 59 17 44 17 28c22 4 33 13 29 31Z" />
      <path className={styles.petal} d="M54 76c-4-23 11-35 33-39-1 23-12 36-33 39Z" />
      <path className={styles.petal} d="M46 93C22 94 9 78 9 59c26 4 39 15 37 34Z" />
      <path className={styles.veins} d="m50 29 0-13M25 40l14 12m37-4L61 67M19 69l20 17" />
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
