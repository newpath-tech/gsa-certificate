document.addEventListener('DOMContentLoaded', () => {
    const generateBtn = document.getElementById('generate-btn');
    const statusMessage = document.getElementById('status-message');
    const loadingSpinner = document.getElementById('loading-spinner');

    const downloadSection = document.getElementById('download-section');
    const manualDownloadBtn = document.getElementById('manual-download-btn');
    let latestZipContent = null;

    if (manualDownloadBtn) {
        manualDownloadBtn.addEventListener('click', () => {
            if (latestZipContent) {
                saveAs(latestZipContent, 'Interview_Certificates.zip');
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

            if (cropper) {
                cropper.destroy();
            }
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

    const fontLoadPromise = document.fonts.load('bold 50px "GoogleSans"');

    generateBtn.addEventListener('click', async () => {
        const certDate = document.getElementById('cert-date').value.trim();
        const certInitiative = document.getElementById('cert-initiative').value.trim();
        const certInstitute = document.getElementById('cert-institute').value.trim();
        const studentsData = document.getElementById('students-data').value.trim();

        if (!certDate || !studentsData || !certInitiative || !certInstitute) {
            showStatus('Please fill in the date, initiative, institute, and student list.', 'error');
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
                showStatus('No valid student names found. Please check the formatting.', 'error');
                setLoading(false);
                return;
            }

            let signatureImg = null;
            if (croppedSignatureBlob) {
                signatureUrl = URL.createObjectURL(croppedSignatureBlob);
                signatureImg = await loadImage(signatureUrl);
            } else if (signatureUpload.files[0]) {
                signatureUrl = URL.createObjectURL(signatureUpload.files[0]);
                signatureImg = await loadImage(signatureUrl);
            }

            let template;
            try {
                template = await loadImage(`./Certificates/ai.jpg`);
            } catch (e) {
                throw new Error('Interview certificate template not found.');
            }

            const zip = new JSZip();
            const canvas = document.getElementById('cert-canvas');
            const ctx = canvas.getContext('2d');
            const usedFilenames = new Map();

            for (const student of students) {
                canvas.width = template.width;
                canvas.height = template.height;

                ctx.drawImage(template, 0, 0);
                ctx.fillStyle = '#000000';
                ctx.textBaseline = 'alphabetic';

                // --- Draw Name (line at y=0.4464, x=0.236..0.764) ---
                const nameFontSize = fitFontSize(ctx, student.name, canvas.height * 0.038, canvas.width * 0.50, canvas.height * 0.022);
                ctx.font = `bold ${nameFontSize}px "GoogleSans", sans-serif`;
                ctx.textAlign = 'center';
                const nameY = canvas.height * 0.440;
                ctx.fillText(student.name, canvas.width * 0.500, nameY);

                // --- Draw Initiative Inline (line at y=0.5559, x=0.2765..0.6606, center=0.4685) ---
                const initFontSize = fitFontSize(ctx, certInitiative, canvas.height * 0.025, canvas.width * 0.365, canvas.height * 0.015);
                ctx.font = `bold ${initFontSize}px "GoogleSans", sans-serif`;
                ctx.textAlign = 'center';
                const initInlineX = canvas.width * 0.4685;
                const initInlineY = canvas.height * 0.550;

                const initWidth = ctx.measureText(certInitiative).width;
                ctx.fillStyle = 'rgba(255, 240, 180, 0.85)';
                ctx.fillRect(
                    initInlineX - initWidth / 2 - (canvas.width * 0.005),
                    initInlineY - (initFontSize * 0.92),
                    initWidth + (canvas.width * 0.01),
                    initFontSize * 1.08
                );

                ctx.fillStyle = '#000000';
                ctx.fillText(certInitiative, initInlineX, initInlineY);

                // --- Draw Institute Inline (starts at x=0.635, fits inside right border <= 0.945) ---
                const instMaxWidth = canvas.width * 0.310;
                const instFontSize = fitFontSize(ctx, certInstitute, canvas.height * 0.025, instMaxWidth, canvas.height * 0.012);
                ctx.font = `bold ${instFontSize}px "GoogleSans", sans-serif`;
                ctx.textAlign = 'left';
                const instInlineX = canvas.width * 0.635;
                const instInlineY = canvas.height * 0.611;
                ctx.fillText(certInstitute, instInlineX, instInlineY, instMaxWidth);

                // --- Draw Date Bottom (line at y=0.8676, x=0.1313..0.3266, center=0.229) ---
                const bottomY = canvas.height * 0.861;
                const dateFontSize = fitFontSize(ctx, certDate, canvas.height * 0.024, canvas.width * 0.185, canvas.height * 0.014);
                ctx.font = `bold ${dateFontSize}px "GoogleSans", sans-serif`;
                ctx.textAlign = 'center';
                ctx.fillText(certDate, canvas.width * 0.229, bottomY);

                // --- Draw Initiative Bottom (line at y=0.8676, x=0.4021..0.5977, center=0.500) ---
                const initBottomFontSize = fitFontSize(ctx, certInitiative, canvas.height * 0.024, canvas.width * 0.185, canvas.height * 0.014);
                ctx.font = `bold ${initBottomFontSize}px "GoogleSans", sans-serif`;
                ctx.fillText(certInitiative, canvas.width * 0.500, bottomY);

                // --- Draw Signature (line at y=0.8676, x=0.6731..0.8684, center=0.7708) ---
                const sigXCenter = canvas.width * 0.7708;
                if (signatureImg) {
                    const sigWidth = canvas.width * 0.175;
                    const sigHeight = (signatureImg.height / signatureImg.width) * sigWidth;
                    const sigBottomY = canvas.height * 0.865;
                    ctx.drawImage(signatureImg, sigXCenter - (sigWidth / 2), sigBottomY - sigHeight, sigWidth, sigHeight);
                }

                // Convert to Blob and add to zip
                const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
                const safeName = student.name.replace(/[^a-zA-Z0-9 ]/g, '').trim().replace(/\s+/g, '_') || 'Student';
                const baseFilename = `${safeName}_Interview`;
                const count = (usedFilenames.get(baseFilename) || 0) + 1;
                usedFilenames.set(baseFilename, count);
                const filename = count > 1 ? `${baseFilename}_${count}.jpg` : `${baseFilename}.jpg`;
                zip.file(filename, blob);
            }

            // Generate ZIP
            showStatus('Packaging certificates into ZIP... 📦', 'info');
            latestZipContent = await zip.generateAsync({ type: 'blob' });
            saveAs(latestZipContent, 'Interview_Certificates.zip');

            if (downloadSection) downloadSection.style.display = 'block';
            showStatus(`Done! Generated ${students.length} Interview certificates in ZIP. 🎉`, 'success');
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
            const nameRaw = line.trim();
            const parts = nameRaw.split(',');
            const name = capitalizeName(parts[0].trim());
            if (name) {
                students.push({ name });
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
