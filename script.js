document.addEventListener('DOMContentLoaded', () => {
    const generateBtn = document.getElementById('generate-btn');
    const statusMessage = document.getElementById('status-message');
    const loadingSpinner = document.getElementById('loading-spinner');
    const monthSelect = document.getElementById('cert-month');
    const downloadSection = document.getElementById('download-section');
    const manualDownloadBtn = document.getElementById('manual-download-btn');
    let latestZipContent = null;

    if (manualDownloadBtn) {
        manualDownloadBtn.addEventListener('click', () => {
            if (latestZipContent) {
                saveAs(latestZipContent, 'Certificates.zip');
            }
        });
    }

    // Cropper elements
    const cropperModal = document.getElementById('cropper-modal');
    const imageToCrop = document.getElementById('image-to-crop');
    const cancelCropBtn = document.getElementById('cancel-crop-btn');
    const saveCropBtn = document.getElementById('save-crop-btn');
    const signatureUpload = document.getElementById('signature-upload');
    let cropper = null;
    let croppedSignatureBlob = null;
    let previewObjectUrl = null;

    signatureUpload.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            if (previewObjectUrl) {
                URL.revokeObjectURL(previewObjectUrl);
            }
            previewObjectUrl = URL.createObjectURL(file);
            imageToCrop.src = previewObjectUrl;
            cropperModal.style.display = 'flex';

            // Initialize Cropper
            if (cropper) {
                cropper.destroy();
            }
            // Small timeout to allow modal to display and image to load
            setTimeout(() => {
                cropper = new Cropper(imageToCrop, {
                    aspectRatio: 1660 / 678,
                    viewMode: 1,
                    autoCropArea: 1,
                });
            }, 100);
        }
    });

    cancelCropBtn.addEventListener('click', () => {
        cropperModal.style.display = 'none';
        signatureUpload.value = ''; // Reset input
        croppedSignatureBlob = null;
        if (previewObjectUrl) {
            URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = null;
        }
        if (cropper) {
            cropper.destroy();
            cropper = null;
        }
    });

    saveCropBtn.addEventListener('click', () => {
        if (cropper) {
            const canvas = cropper.getCroppedCanvas({
                width: 1660,
                height: 678
            });
            canvas.toBlob((blob) => {
                croppedSignatureBlob = blob;
                cropperModal.style.display = 'none';
                showStatus('Signature cropped and ready! ✅', 'success');
            }, 'image/png');
        }
    });

    // Ensure fonts are loaded before drawing on canvas
    const fontLoadPromise = document.fonts.load('bold 50px "GoogleSans"');

    // Load available months from manifest (fallback to probing if manifest missing)
    probeAvailableMonths();

    async function probeAvailableMonths() {
        let validMonths = [];

        try {
            const res = await fetch('./Certificates/months.json', { cache: 'no-cache' });
            if (res.ok) {
                const list = await res.json();
                if (Array.isArray(list)) {
                    validMonths = list.map(m => String(m).trim().toLowerCase()).filter(Boolean);
                }
            }
        } catch (err) {
            console.warn('months.json not found, probing folders...', err);
        }

        if (validMonths.length === 0) {
            const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
            const promises = months.map(month => {
                return new Promise((resolve) => {
                    const img = new Image();
                    img.onload = () => resolve(month);
                    img.onerror = () => resolve(null);
                    img.src = `./Certificates/months/${month}/part.jpg`;
                });
            });
            const results = await Promise.all(promises);
            validMonths = results.filter(m => m !== null);
        }

        monthSelect.innerHTML = ''; // Clear loading text

        if (validMonths.length === 0) {
            monthSelect.innerHTML = '<option value="">No certificate months found</option>';
            generateBtn.disabled = true;
        } else {
            validMonths.forEach(m => {
                const option = document.createElement('option');
                option.value = m;
                option.textContent = m.charAt(0).toUpperCase() + m.slice(1);
                monthSelect.appendChild(option);
            });
            generateBtn.disabled = false;
        }
    }

    generateBtn.addEventListener('click', async () => {
        const certMonth = document.getElementById('cert-month').value;
        const certDate = document.getElementById('cert-date').value.trim();
        const studentsData = document.getElementById('students-data').value.trim();

        if (!certMonth || !certDate || !studentsData) {
            showStatus('Please select a month, enter a date, and add the student list.', 'error');
            return;
        }

        let signatureUrl = null;
        try {
            if (downloadSection) downloadSection.style.display = 'none';
            setLoading(true);
            showStatus('Generating certificates... ✨', 'info');

            await document.fonts.ready;
            await fontLoadPromise;

            const students = parseStudents(studentsData);
            if (students.length === 0) {
                showStatus('No valid student entries found. Please check the formatting.', 'error');
                setLoading(false);
                return;
            }

            // Load signature image if provided
            let signatureImg = null;
            if (croppedSignatureBlob) {
                signatureUrl = URL.createObjectURL(croppedSignatureBlob);
                signatureImg = await loadImage(signatureUrl);
            } else if (signatureUpload.files[0]) {
                signatureUrl = URL.createObjectURL(signatureUpload.files[0]);
                signatureImg = await loadImage(signatureUrl);
            }

            // Pre-load only required certificate templates
            const requiredTypes = new Set(students.map(s => s.type));
            const templates = {};
            const displayMonth = certMonth.charAt(0).toUpperCase() + certMonth.slice(1);

            if (requiredTypes.has('winner')) {
                try {
                    templates.winner = await loadImage(`./Certificates/months/${certMonth}/win.jpg`);
                } catch (e) {
                    throw new Error(`No winner certificate template found for ${displayMonth}.`);
                }
            }

            if (requiredTypes.has('participant')) {
                try {
                    templates.participant = await loadImage(`./Certificates/months/${certMonth}/part.jpg`);
                } catch (e) {
                    throw new Error(`No participant certificate template found for ${displayMonth}.`);
                }
            }

            const zip = new JSZip();
            const canvas = document.getElementById('cert-canvas');
            const ctx = canvas.getContext('2d');
            const usedFilenames = new Map();

            for (const student of students) {
                const template = templates[student.type];
                if (!template) {
                    console.error(`Invalid type for ${student.name}`);
                    continue;
                }

                // Set canvas size to match template
                canvas.width = template.width;
                canvas.height = template.height;

                // Draw background
                ctx.drawImage(template, 0, 0);

                // Configure Text
                ctx.fillStyle = '#000000';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'alphabetic';

                // --- Draw Name (line at y=0.5316, x=0.2195..0.7804, center=0.500) ---
                const nameFontSize = fitFontSize(ctx, student.name, canvas.height * 0.045, canvas.width * 0.54, canvas.height * 0.024);
                ctx.font = `bold ${nameFontSize}px "GoogleSans", sans-serif`;
                const nameY = canvas.height * 0.525;
                ctx.fillText(student.name, canvas.width * 0.500, nameY);

                // --- Draw Date (line at y=0.8522, x=0.1115..0.2563, center=0.1839) ---
                const dateFontSize = fitFontSize(ctx, certDate, canvas.height * 0.024, canvas.width * 0.138, canvas.height * 0.014);
                ctx.font = `bold ${dateFontSize}px "GoogleSans", sans-serif`;
                ctx.textAlign = 'center';
                const dateX = canvas.width * 0.1839;
                const bottomY = canvas.height * 0.846;
                ctx.fillText(certDate, dateX, bottomY);

                // --- Draw Signature (line at y=0.8522, x=0.7436..0.8883, center=0.8159) ---
                const sigXCenter = canvas.width * 0.8159;
                if (signatureImg) {
                    const sigWidth = canvas.width * 0.145;
                    const sigHeight = (signatureImg.height / signatureImg.width) * sigWidth;
                    const sigBottomY = canvas.height * 0.850;
                    ctx.drawImage(signatureImg, sigXCenter - (sigWidth / 2), sigBottomY - sigHeight, sigWidth, sigHeight);
                }

                // Convert to Blob and add to zip
                const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
                const safeName = student.name.replace(/[^a-zA-Z0-9 ]/g, '').trim().replace(/\s+/g, '_') || 'Student';
                const typeLabel = student.type.charAt(0).toUpperCase() + student.type.slice(1);
                const baseFilename = `${safeName}_${typeLabel}`;
                const count = (usedFilenames.get(baseFilename) || 0) + 1;
                usedFilenames.set(baseFilename, count);
                const filename = count > 1 ? `${baseFilename}_${count}.jpg` : `${baseFilename}.jpg`;
                zip.file(filename, blob);
            }

            // Generate ZIP
            showStatus('Packaging certificates into ZIP... 📦', 'info');
            latestZipContent = await zip.generateAsync({ type: 'blob' });
            saveAs(latestZipContent, 'Certificates.zip');

            if (downloadSection) downloadSection.style.display = 'block';
            showStatus(`Done! Generated ${students.length} certificates in ZIP. 🎉`, 'success');
        } catch (error) {
            console.error(error);
            showStatus(error.message || 'An error occurred during generation.', 'error');
        } finally {
            if (signatureUrl) {
                URL.revokeObjectURL(signatureUrl);
            }
            setLoading(false);
        }
    });

    function parseStudents(data) {
        const lines = data.split('\n');
        const students = [];
        for (const line of lines) {
            if (!line.trim()) continue;

            // Assume format: "Name, Type"
            const parts = line.split(',');
            if (parts.length >= 2) {
                const nameRaw = parts[0].trim();
                const name = capitalizeName(nameRaw);
                const typeRaw = parts[1].trim().toLowerCase();

                // Determine type: allow 'w', 'p', or empty
                let type = '';
                if (typeRaw === 'w' || typeRaw === 'winner') {
                    type = 'winner';
                } else if (typeRaw === 'p' || typeRaw === 'participant' || typeRaw === '') {
                    type = 'participant';
                } else {
                    throw new Error(`Invalid type "${parts[1].trim()}" for "${nameRaw}". Please use W or P.`);
                }

                if (name) {
                    students.push({ name, type });
                }
            } else if (parts.length === 1 && parts[0].trim()) {
                // If they just typed a name, default to participant
                students.push({ name: capitalizeName(parts[0].trim()), type: 'participant' });
            }
        }
        return students;
    }

    function fitFontSize(ctx, text, baseSize, maxWidth, minSize) {
        let size = baseSize;
        ctx.font = `bold ${size}px "GoogleSans", sans-serif`;
        const measured = ctx.measureText(text).width;
        if (measured > maxWidth && measured > 0) {
            size = Math.max(minSize, baseSize * (maxWidth / measured));
        }
        return size;
    }

    function capitalizeName(name) {
        return name.split(' ')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(' ');
    }

    function loadImage(src) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'Anonymous';
            img.onload = () => resolve(img);
            img.onerror = (e) => reject(new Error('Failed to load image: ' + src));
            img.src = src;
        });
    }

    function showStatus(message, type) {
        statusMessage.textContent = message;
        statusMessage.className = type;
    }

    function setLoading(isLoading) {
        generateBtn.disabled = isLoading;
        loadingSpinner.style.display = isLoading ? 'block' : 'none';
        generateBtn.querySelector('span').textContent = isLoading ? 'Generating Certificates... ⏳' : 'Generate & Download ZIP ✨';
    }
});