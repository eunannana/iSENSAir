import Image from "next/image";
import styles from "./MonitoringHeader.module.css";

export function MonitoringBrand() {
  return (
    <span className={styles.brand}>
      <Image src="/favicon.ico" alt="" width={46} height={46} unoptimized />
      iSENS-Air
    </span>
  );
}

export default function MonitoringHeader({ className }: { className: string }) {
  return (
    <header className={`${styles.overview} ${className}`}>
      <div>
        <h1>Pahang River Monitoring</h1>
        <p>River water quality readings and trends.</p>
      </div>
    </header>
  );
}
