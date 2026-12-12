import Image from "next/image";
import styles from "./MonitoringHeader.module.css";

export default function MonitoringHeader({ className }: { className: string }) {
  return (
    <header className={`${styles.overview} ${className}`}>
      <div className={styles.titleRow}>
        <span className={styles.brand}>
          <Image src="/favicon.ico" alt="" width={29} height={29} unoptimized />
          iSENS-Air
        </span>
        <h1>Pahang River Monitoring</h1>
      </div>
      <p>Monitor river water quality readings and trends.</p>
    </header>
  );
}
