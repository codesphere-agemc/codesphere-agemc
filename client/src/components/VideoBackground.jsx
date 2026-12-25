import { useEffect, useRef } from 'react';
import '../css/VideoBackground.css';
import campusVideo from '../assets/campusVideo.mp4';
import winterCampusVideo from '../assets/winterCampus.mp4';
import { useTheme } from '../context/ThemeContext';
import { mediaUrl } from '../lib/platform';

// rotate: 'left' or 'right' turns a sideways-recorded video upright (90deg).
const VideoBackground = ({ src, rotate }) => {
  const { snowfall } = useTheme();
  const activeSrc = mediaUrl(src || (snowfall ? winterCampusVideo : campusVideo));
  const videoRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;

    if (!video) return;

    video.playbackRate = 0.5;
  }, []);

  return (
    <div
      className="video-background  top-0 start-0 w-100 h-100 overflow-hidden"
      aria-hidden="true"
    >
      <video
        key={activeSrc}
        ref={videoRef}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        className={`video-background-media ${rotate ? `is-rotated-${rotate}` : ''}`}
      >
        <source src={activeSrc} type="video/mp4" />
      </video>

      <div className="video-background-overlay position-absolute top-0 start-0 w-100 h-100" />
    </div>
  );
};

export default VideoBackground;