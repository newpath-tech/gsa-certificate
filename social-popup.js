(() => {
    const MESSAGES = [
        'Support my work with a follow on Instagram and a connection on LinkedIn!',
        'Enjoying the content? Drop a follow on Instagram or connect with me on LinkedIn!',
        'Let’s stay connected — follow on Instagram & connect on LinkedIn.'
    ];

    const INSTAGRAM_URL = 'https://www.instagram.com/s_gokul_verse?igsi=Z2VsbTkzbWRxbDFx';
    const LINKEDIN_URL = 'https://in.linkedin.com/in/gokul-s-7988b7356?trk=public_post_follow-view-profile';
    const STORAGE_KEY = 'gsa_last_social_popup_idx';
    const DURATION_SECONDS = 10;

    function pickAlternatingRandomMessage() {
        let lastIndex = -1;
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved !== null) {
                const parsed = parseInt(saved, 10);
                if (!Number.isNaN(parsed)) {
                    lastIndex = parsed;
                }
            }
        } catch (_) {
            // Ignore storage access errors in restricted environments
        }

        const candidateIndices = MESSAGES.map((_, idx) => idx).filter(idx => idx !== lastIndex);
        const chosenIndex = candidateIndices[Math.floor(Math.random() * candidateIndices.length)];

        try {
            localStorage.setItem(STORAGE_KEY, String(chosenIndex));
        } catch (_) {
            // Ignore storage access errors
        }

        return MESSAGES[chosenIndex];
    }

    function createPopupElement(message) {
        const overlay = document.createElement('div');
        overlay.id = 'social-popup-modal';
        overlay.className = 'modal-overlay social-popup-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'social-popup-title');

        overlay.innerHTML = `
            <div class="modal-content social-popup-card">
                <button type="button" class="social-popup-close" aria-label="Close popup (available after 10s)" title="Closes automatically in 10s" disabled>&times;</button>
                <div class="social-popup-badge">Stay Connected ✨</div>
                <h2 id="social-popup-title" class="social-popup-message"></h2>
                <div class="connect-social-links social-popup-actions">
                    <a href="${INSTAGRAM_URL}" target="_blank" rel="noopener noreferrer"
                        class="social-icon-btn instagram-btn" aria-label="Instagram Profile">
                        <svg viewBox="0 0 24 24" aria-hidden="true" class="social-svg">
                            <path fill="currentColor"
                                d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5Zm9.65 1.55a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 1.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z" />
                        </svg>
                        <span>Instagram</span>
                    </a>
                    <a href="${LINKEDIN_URL}" target="_blank" rel="noopener noreferrer"
                        class="social-icon-btn linkedin-btn" aria-label="LinkedIn Profile">
                        <svg viewBox="0 0 24 24" aria-hidden="true" class="social-svg">
                            <path fill="currentColor"
                                d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14Zm-11.5 6.75H5v8.5h2.5v-8.5ZM6.25 5.75a1.45 1.45 0 1 0 0 2.9 1.45 1.45 0 0 0 0-2.9ZM19 13.1c0-2.4-1.28-3.6-3.15-3.6-1.45 0-2.1.8-2.46 1.36v-1.11H11v8.5h2.45v-4.5c0-1.18.22-2.32 1.68-2.32 1.44 0 1.46 1.34 1.46 2.4v4.42H19v-5.15Z" />
                        </svg>
                        <span>LinkedIn</span>
                    </a>
                </div>
                <div class="social-popup-timer">
                    <span class="social-popup-countdown">Closing in ${DURATION_SECONDS}s</span>
                    <div class="social-popup-progress-track">
                        <div class="social-popup-progress-bar"></div>
                    </div>
                </div>
            </div>
        `;

        overlay.querySelector('.social-popup-message').textContent = message;
        return overlay;
    }

    function showSocialPopup() {
        const message = pickAlternatingRandomMessage();
        const overlay = createPopupElement(message);
        document.body.appendChild(overlay);

        const countdownEl = overlay.querySelector('.social-popup-countdown');
        const closeBtn = overlay.querySelector('.social-popup-close');
        const progressBar = overlay.querySelector('.social-popup-progress-bar');

        let remaining = DURATION_SECONDS;
        let closed = false;

        // Trigger CSS progress bar transition smoothly on next frame
        requestAnimationFrame(() => {
            progressBar.style.transition = `width ${DURATION_SECONDS}s linear`;
            progressBar.style.width = '0%';
        });

        const intervalId = setInterval(() => {
            remaining -= 1;
            if (remaining <= 0) {
                closePopup();
            } else {
                countdownEl.textContent = `Closing in ${remaining}s`;
            }
        }, 1000);

        const timeoutId = setTimeout(closePopup, DURATION_SECONDS * 1000);

        function closePopup() {
            if (closed) return;
            closed = true;
            clearInterval(intervalId);
            clearTimeout(timeoutId);
            document.removeEventListener('keydown', blockEscape, true);
            overlay.classList.add('closing');
            setTimeout(() => {
                overlay.remove();
            }, 220);
        }

        function blockEscape(e) {
            if (e.key === 'Escape' && remaining > 0) {
                e.preventDefault();
                e.stopPropagation();
            }
        }

        // Prevent closing via Escape, close button, or backdrop click during the 10s timer
        document.addEventListener('keydown', blockEscape, true);
        closeBtn.addEventListener('click', () => {
            if (remaining <= 0) {
                closePopup();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', showSocialPopup);
    } else {
        showSocialPopup();
    }
})();
