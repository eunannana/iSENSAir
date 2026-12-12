import styles from "./Footer.module.css";

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <p className={styles.credits}>
          <span><strong>PAIP · BKSA · NAHRIM</strong></span>{" "}
          <span className={styles.separator} aria-hidden="true">|</span>{" "}
          <span>AI partner <strong>EAESB</strong></span>{" "}
          <span className={styles.separator} aria-hidden="true">|</span>{" "}
          <span>iSENS Solutions Sdn. Bhd.</span>
        </p>
        <p className={styles.contact}>
          <strong>Contact</strong>{" "}
          <a href="mailto:kamarul@umpsa.edu.my">kamarul@umpsa.edu.my</a>
        </p>
        <p className={styles.disclaimer}>
          <strong>Disclaimer</strong>{" "}
          For research and monitoring only. Prediction accuracy may vary. Use and interpret the data responsibly.
        </p>
      </div>
    </footer>
  );
}
