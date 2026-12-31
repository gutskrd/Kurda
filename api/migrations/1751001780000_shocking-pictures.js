/** A picture refused as shocking (cruelty, filth) says so, instead of being refused without a reason. */
export const up = (pgm) => {
  pgm.dropConstraint('image_scans', 'image_scans_reason_check');
  pgm.addConstraint('image_scans', 'image_scans_reason_check', { check: "reason IN ('sexual','violence','self_harm','hate','shocking','other')" });
  // Nothing but a shocking picture was refused at upload without a reason.
  pgm.sql(`UPDATE image_scans SET reason = 'shocking' WHERE outcome = 'refused' AND reason = 'other'`);
};

export const down = (pgm) => {
  pgm.dropConstraint('image_scans', 'image_scans_reason_check');
  pgm.sql(`UPDATE image_scans SET reason = 'other' WHERE reason = 'shocking'`);
  pgm.addConstraint('image_scans', 'image_scans_reason_check', { check: "reason IN ('sexual','violence','self_harm','hate','other')" });
};
