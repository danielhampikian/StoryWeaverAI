// The Between: where you wait while the first scene is written.
// It opens out of the door you just crossed (the clip-path animation starts at the door's rect),
// fills the screen with the dream field you can play by touching it, and puts Vesper in the
// middle to keep you company and ask for details to weave into the story.
import React, { useEffect, useRef } from 'react';
import DreamField from '../dream/DreamField';
import { useDream, usePlaySurface } from '../dream/DreamContext';
import Companion from '../companion/Companion';

function Between({ portalRect, reducedMotion, ready, onEnter, premise, companionProps }) {
  const controller = useDream();
  const surface = usePlaySurface({ mode: 'field' });
  const enterRef = useRef(null);

  useEffect(() => {
    if (ready) enterRef.current?.focus();
  }, [ready]);

  return (
    <div
      className={`crossing between${reducedMotion ? ' crossing--still' : ''}${ready ? ' is-ready' : ''}`}
      style={portalRect ? {
        '--from-top': `${portalRect.top}px`,
        '--from-right': `${window.innerWidth - portalRect.right}px`,
        '--from-bottom': `${Math.max(0, window.innerHeight - portalRect.bottom)}px`,
        '--from-left': `${portalRect.left}px`,
        '--from-radius': `${portalRect.width / 2}px`
      } : undefined}
    >
      <DreamField field={controller.field} className="between__field" reducedMotion={reducedMotion} />
      <div className="between__surface" {...surface} aria-hidden="true" />
      <main className="between__stage">
        <p className="crossing__words">{ready ? 'The scene is waiting' : 'Stepping through'}</p>
        {ready ? (
          <button type="button" className="cross-button between__enter" ref={enterRef} onClick={onEnter}>
            Enter the scene
          </button>
        ) : (
          <p className="between__hint">Touch the water anywhere to make it sing.</p>
        )}
        {companionProps?.vesper?.resting ? (
          <div className="between__quiet">
            <p className="between__hint">Vesper is resting. The Loom and the water are yours.</p>
            {companionProps.onVesper && (
              <button type="button" className="text-button text-button--light" onClick={() => companionProps.onVesper({ resting: false })}>
                Wake Vesper
              </button>
            )}
          </div>
        ) : (
          <Companion variant="between" waiting={!ready} ready={ready} premise={premise} {...companionProps} />
        )}
      </main>
    </div>
  );
}

export default Between;
