"use client";
import { motion } from "motion/react";

/** Route transition: soft directional fade for every module change. */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10, filter: "blur(3px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.4, ease: [0.2, 0.7, 0.2, 1] }}>
      {children}
    </motion.div>
  );
}
