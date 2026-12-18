/**
 * The only two pieces of copy in the intro. The visible gold face and its
 * extruded 3D side are painted by CSS pseudo-elements from `data-text`, so the
 * DOM stays at exactly two text nodes and the metallic sheen can be animated
 * without per-frame React work.
 */
export function ChristmasTypography() {
  return (
    <div className="ci-reveal">
      <p className="ci-brand" data-text="DEVPULSE">
        DEVPULSE
      </p>
      <p className="ci-greeting" data-text="MERRY CHRISTMAS!">
        MERRY CHRISTMAS!
      </p>
    </div>
  );
}
