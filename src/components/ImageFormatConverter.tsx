import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  Container, Typography, Box, Paper, Grid, Button, Slider, Select,
  MenuItem, FormControl, Alert, LinearProgress, IconButton, Tooltip,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Snackbar, Switch, FormControlLabel, Dialog, DialogTitle, DialogContent,
  DialogActions, Divider
} from '@mui/material';
import {
  UploadFile as UploadFileIcon,
  Download as DownloadIcon,
  DeleteOutline as DeleteIcon,
  CheckCircle as CheckCircleIcon,
  ErrorOutline as ErrorIcon,
  Archive as ArchiveIcon,
  Transform as TransformIcon,
  Visibility as PreviewIcon,
  Close as CloseIcon,
  Animation as AnimationIcon,
  Security as SecurityIcon,
  Extension as ExtensionIcon
} from '@mui/icons-material';
import JSZip from 'jszip';
import AdPlaceholder, { LateralAds } from './AdPlaceholder';
import {
  FORMAT_DEFINITIONS,
  FORMAT_MAP,
  OutputFormatId,
  SUPPORTED_INPUT_ACCEPT,
  convertImageFile
} from '../utils/imageFormatEngine';

interface QueuedFile {
  id: string;
  file: File;
  targetFormat: OutputFormatId;
  quality: number;
  bgColor: string;
  preserveGifAnimation: boolean;
  status: 'queued' | 'converting' | 'done' | 'error';
  progress: number;
  stageText?: string;
  originalSize: number;
  isGifInput: boolean;
  width?: number;
  height?: number;
  frameCount?: number;
  isAnimatedOutput?: boolean;
  note?: string;
  convertedBlob?: Blob;
  convertedSize?: number;
  previewUrl?: string;
  originalUrl?: string;
  errorMsg?: string;
  outputName: string;
}

const formatBytes = (bytes: number): string => {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
};

const POPULAR_FORMATS = FORMAT_DEFINITIONS.filter((f) => f.category === 'popular');
const RARE_FORMATS = FORMAT_DEFINITIONS.filter((f) => f.category === 'rare');

const ImageFormatConverter: React.FC = () => {
  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [globalFormat, setGlobalFormat] = useState<OutputFormatId>('webp');
  const [globalQuality, setGlobalQuality] = useState<number>(85);
  const [bgColor, setBgColor] = useState<string>('#ffffff');
  const [preserveGifAnimation, setPreserveGifAnimation] = useState<boolean>(true);
  const [isConvertingAll, setIsConvertingAll] = useState<boolean>(false);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [previewItem, setPreviewItem] = useState<QueuedFile | null>(null);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'error' }>({
    open: false,
    message: '',
    severity: 'info',
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const urlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const trackedUrls = urlsRef.current;
    return () => {
      trackedUrls.forEach((url) => URL.revokeObjectURL(url));
      trackedUrls.clear();
    };
  }, []);

  const registerUrl = (blob: Blob | File): string => {
    const url = URL.createObjectURL(blob);
    urlsRef.current.add(url);
    return url;
  };

  const revokeUrl = (url?: string) => {
    if (url && urlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      urlsRef.current.delete(url);
    }
  };

  const addFiles = useCallback(
    (newFiles: File[]) => {
      const validImages = newFiles.filter(
        (f) =>
          f.type.startsWith('image/') ||
          /\.(png|apng|jpe?g|webp|gif|avif|bmp|ico|tga|tiff?|qoi|ppm|pgm|pnm|svg)$/i.test(f.name)
      );

      if (validImages.length === 0) {
        setToast({
          open: true,
          message: 'Ninguno de los archivos seleccionados corresponde a un formato de imagen compatible.',
          severity: 'error',
        });
        return;
      }

      const extDef = FORMAT_MAP[globalFormat];
      const newQueued: QueuedFile[] = validImages.map((file) => {
        const extIdx = file.name.lastIndexOf('.');
        const baseName = extIdx > -1 ? file.name.substring(0, extIdx) : file.name;
        const isGif = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
        const originalUrl =
          file.type.startsWith('image/') && !/\.(tga|qoi|ppm|pgm|pnm|tiff?)$/i.test(file.name)
            ? registerUrl(file)
            : undefined;

        return {
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          targetFormat: globalFormat,
          quality: globalQuality,
          bgColor,
          preserveGifAnimation,
          status: 'queued',
          progress: 0,
          originalSize: file.size,
          isGifInput: isGif,
          originalUrl,
          outputName: `${baseName}.${extDef.extension}`,
        };
      });

      setFiles((prev) => [...prev, ...newQueued]);
      setToast({
        open: true,
        message: `${validImages.length} ${validImages.length > 1 ? 'imágenes añadidas' : 'imagen añadida'} a la cola.`,
        severity: 'success',
      });
    },
    [globalFormat, globalQuality, bgColor, preserveGifAnimation]
  );

  const handleConvertAll = async () => {
    if (files.length === 0) return;
    setIsConvertingAll(true);

    const pendingIndices = files
      .map((f, idx) => (f.status !== 'done' ? idx : -1))
      .filter((idx) => idx !== -1);

    if (pendingIndices.length === 0) {
      setToast({ open: true, message: 'Todos los archivos de la lista ya fueron convertidos.', severity: 'info' });
      setIsConvertingAll(false);
      return;
    }

    let successCount = 0;
    let errorCount = 0;

    for (const idx of pendingIndices) {
      const current = files[idx];
      if (!current) continue;

      setFiles((prev) =>
        prev.map((item) =>
          item.id === current.id
            ? { ...item, status: 'converting', progress: 5, stageText: 'Iniciando...', errorMsg: undefined }
            : item
        )
      );

      try {
        const result = await convertImageFile(current.file, {
          targetFormat: current.targetFormat,
          quality: current.quality,
          bgColor: current.bgColor,
          preserveGifAnimation: current.preserveGifAnimation,
          onProgress: (percent, stage) => {
            setFiles((prev) =>
              prev.map((item) =>
                item.id === current.id ? { ...item, progress: percent, stageText: stage } : item
              )
            );
          },
        });

        const previewEligible = ['webp', 'png', 'apng', 'jpeg', 'gif', 'avif', 'bmp', 'ico', 'svg'].includes(
          current.targetFormat
        );
        const previewUrl = previewEligible ? registerUrl(result.blob) : undefined;

        setFiles((prev) =>
          prev.map((item) => {
            if (item.id !== current.id) return item;
            revokeUrl(item.previewUrl);
            return {
              ...item,
              status: 'done',
              progress: 100,
              stageText: 'Completado',
              convertedBlob: result.blob,
              convertedSize: result.blob.size,
              outputName: result.outputName,
              width: result.width,
              height: result.height,
              frameCount: result.frameCount,
              isAnimatedOutput: result.isAnimatedOutput,
              note: result.note,
              previewUrl,
            };
          })
        );
        successCount++;
      } catch (err) {
        errorCount++;
        const msg = err instanceof Error ? err.message : 'Error al procesar el archivo.';
        setFiles((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? { ...item, status: 'error', progress: 0, stageText: undefined, errorMsg: msg }
              : item
          )
        );
      }
    }

    setIsConvertingAll(false);
    if (errorCount > 0 && successCount === 0) {
      setToast({ open: true, message: 'No se pudieron convertir los archivos seleccionados.', severity: 'error' });
    } else if (errorCount > 0) {
      setToast({
        open: true,
        message: `Convertidos ${successCount} archivos; ${errorCount} presentaron errores.`,
        severity: 'info',
      });
    } else {
      setToast({ open: true, message: 'Conversión completada con éxito.', severity: 'success' });
    }
  };

  const handleDownloadSingle = (item: QueuedFile) => {
    if (!item.convertedBlob) return;
    const url = URL.createObjectURL(item.convertedBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.outputName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    const readyItems = files.filter((f) => f.status === 'done' && f.convertedBlob);
    if (readyItems.length === 0) {
      setToast({ open: true, message: 'No hay imágenes convertidas listas para empaquetar.', severity: 'error' });
      return;
    }

    setIsZipping(true);
    try {
      const zip = new JSZip();
      const usedNames = new Map<string, number>();

      readyItems.forEach((item) => {
        if (!item.convertedBlob) return;
        const count = usedNames.get(item.outputName) || 0;
        usedNames.set(item.outputName, count + 1);
        let finalName = item.outputName;
        if (count > 0) {
          const dotIdx = item.outputName.lastIndexOf('.');
          finalName =
            dotIdx > -1
              ? `${item.outputName.slice(0, dotIdx)}_${count + 1}${item.outputName.slice(dotIdx)}`
              : `${item.outputName}_${count + 1}`;
        }
        zip.file(finalName, item.convertedBlob);
      });

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `designkit_convertidos_${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setToast({ open: true, message: 'Archivo ZIP descargado correctamente.', severity: 'success' });
    } catch {
      setToast({ open: true, message: 'Error al generar el paquete ZIP.', severity: 'error' });
    } finally {
      setIsZipping(false);
    }
  };

  const removeFile = (id: string) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) {
        revokeUrl(target.previewUrl);
        revokeUrl(target.originalUrl);
      }
      return prev.filter((f) => f.id !== id);
    });
  };

  const clearAll = () => {
    files.forEach((f) => {
      revokeUrl(f.previewUrl);
      revokeUrl(f.originalUrl);
    });
    setFiles([]);
    setToast({ open: true, message: 'Cola de archivos vaciada.', severity: 'info' });
  };

  const applyGlobalFormat = (fmt: OutputFormatId) => {
    setGlobalFormat(fmt);
    const ext = FORMAT_MAP[fmt].extension;
    setFiles((prev) =>
      prev.map((f) => {
        revokeUrl(f.previewUrl);
        const extIdx = f.file.name.lastIndexOf('.');
        const baseName = extIdx > -1 ? f.file.name.substring(0, extIdx) : f.file.name;
        return {
          ...f,
          targetFormat: fmt,
          status: 'queued',
          progress: 0,
          stageText: undefined,
          convertedBlob: undefined,
          convertedSize: undefined,
          previewUrl: undefined,
          note: undefined,
          errorMsg: undefined,
          outputName: `${baseName}.${ext}`,
        };
      })
    );
  };

  const applyRowFormat = (id: string, fmt: OutputFormatId) => {
    const ext = FORMAT_MAP[fmt].extension;
    setFiles((prev) =>
      prev.map((f) => {
        if (f.id !== id) return f;
        revokeUrl(f.previewUrl);
        const extIdx = f.file.name.lastIndexOf('.');
        const baseName = extIdx > -1 ? f.file.name.substring(0, extIdx) : f.file.name;
        return {
          ...f,
          targetFormat: fmt,
          status: 'queued',
          progress: 0,
          stageText: undefined,
          convertedBlob: undefined,
          convertedSize: undefined,
          previewUrl: undefined,
          note: undefined,
          errorMsg: undefined,
          outputName: `${baseName}.${ext}`,
        };
      })
    );
  };

  const handleGlobalQualityChange = (val: number) => {
    setGlobalQuality(val);
    setFiles((prev) =>
      prev.map((f) => {
        revokeUrl(f.previewUrl);
        return {
          ...f,
          quality: val,
          status: 'queued',
          progress: 0,
          convertedBlob: undefined,
          convertedSize: undefined,
          previewUrl: undefined,
        };
      })
    );
  };

  const handleBgColorChange = (val: string) => {
    setBgColor(val);
    setFiles((prev) =>
      prev.map((f) => {
        revokeUrl(f.previewUrl);
        return {
          ...f,
          bgColor: val,
          status: 'queued',
          progress: 0,
          convertedBlob: undefined,
          convertedSize: undefined,
          previewUrl: undefined,
        };
      })
    );
  };

  const handlePreserveAnimationChange = (checked: boolean) => {
    setPreserveGifAnimation(checked);
    setFiles((prev) =>
      prev.map((f) => {
        revokeUrl(f.previewUrl);
        return {
          ...f,
          preserveGifAnimation: checked,
          status: 'queued',
          progress: 0,
          convertedBlob: undefined,
          convertedSize: undefined,
          previewUrl: undefined,
        };
      })
    );
  };

  const activeFormatDef = FORMAT_MAP[globalFormat];
  const completedCount = files.filter((f) => f.status === 'done').length;
  const pendingCount = files.filter((f) => f.status !== 'done').length;
  const hasAnyGifQueued = files.some((f) => f.isGifInput);

  return (
    <Container maxWidth="xl" sx={{ py: 4, position: 'relative' }}>
      <LateralAds />

      {/* Header Section */}
      <Box sx={{ mb: 4, textAlign: 'center' }}>
        <Typography
          variant="h4"
          component="h1"
          sx={{ fontWeight: 800, mb: 1, letterSpacing: '-0.02em', textWrap: 'balance' }}
        >
          Conversor Multi-Formato de{' '}
          <Box component="span" sx={{ color: 'primary.main' }}>
            Imágenes y Animaciones
          </Box>
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 740, mx: 'auto', lineHeight: 1.65 }}>
          Convierte entre formatos populares (WebP, PNG, APNG, JPEG, GIF, AVIF) y formatos técnicos o poco frecuentes
          (ICO, BMP, TGA, TIFF, QOI, PPM, SVG) directo en tu navegador. Los GIF animados conservan sus fotogramas y
          tiempos al exportar a APNG o WebP animado.
        </Typography>

        <AdPlaceholder type="horizontal" label="Superior" />
      </Box>

      {/* Format Selection & Conversion Controls */}
      <Paper
        variant="outlined"
        sx={{
          p: { xs: 2, sm: 3 },
          mb: 3,
          borderRadius: 3,
          bgcolor: 'background.paper',
          borderColor: 'rgba(255, 255, 255, 0.08)',
        }}
      >
        <Grid container spacing={3}>
          {/* Format Matrix */}
          <Grid item xs={12} lg={8}>
            <Box sx={{ mb: 2 }}>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: 700, display: 'block', mb: 1, letterSpacing: '0.02em' }}
              >
                Formatos populares
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {POPULAR_FORMATS.map((fmt) => {
                  const selected = globalFormat === fmt.id;
                  return (
                    <Button
                      key={fmt.id}
                      id={`format-btn-${fmt.id}`}
                      variant={selected ? 'contained' : 'outlined'}
                      color={selected ? 'primary' : 'inherit'}
                      size="small"
                      onClick={() => applyGlobalFormat(fmt.id)}
                      sx={{
                        minHeight: { xs: 44, sm: 36 },
                        px: 1.75,
                        borderRadius: 2,
                        fontWeight: selected ? 700 : 600,
                        whiteSpace: 'nowrap',
                        borderColor: selected ? 'primary.main' : 'rgba(255, 255, 255, 0.14)',
                        bgcolor: selected ? 'primary.main' : 'rgba(255, 255, 255, 0.02)',
                        color: selected ? '#fff' : 'text.primary',
                        '&:hover': {
                          borderColor: 'primary.main',
                          bgcolor: selected ? 'primary.dark' : 'rgba(59, 130, 246, 0.1)',
                        },
                      }}
                    >
                      {fmt.id.toUpperCase()}
                    </Button>
                  );
                })}
              </Box>
            </Box>

            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: 700, display: 'block', mb: 1, letterSpacing: '0.02em' }}
              >
                Formatos especiales y ocasionales
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {RARE_FORMATS.map((fmt) => {
                  const selected = globalFormat === fmt.id;
                  return (
                    <Button
                      key={fmt.id}
                      id={`format-btn-${fmt.id}`}
                      variant={selected ? 'contained' : 'outlined'}
                      color={selected ? 'primary' : 'inherit'}
                      size="small"
                      onClick={() => applyGlobalFormat(fmt.id)}
                      sx={{
                        minHeight: { xs: 44, sm: 36 },
                        px: 1.75,
                        borderRadius: 2,
                        fontWeight: selected ? 700 : 600,
                        whiteSpace: 'nowrap',
                        borderColor: selected ? 'primary.main' : 'rgba(255, 255, 255, 0.14)',
                        bgcolor: selected ? 'primary.main' : 'rgba(255, 255, 255, 0.02)',
                        color: selected ? '#fff' : 'text.primary',
                        '&:hover': {
                          borderColor: 'primary.main',
                          bgcolor: selected ? 'primary.dark' : 'rgba(59, 130, 246, 0.1)',
                        },
                      }}
                    >
                      {fmt.id.toUpperCase()}
                    </Button>
                  );
                })}
              </Box>
            </Box>

            {/* Active Format Specification Line (unboxed clean metadata) */}
            <Box
              sx={{
                mt: 2.25,
                pt: 1.75,
                borderTop: '1px solid rgba(255, 255, 255, 0.07)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 1.25,
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                {activeFormatDef.label}
              </Typography>
              <Typography variant="caption" color="text.secondary" aria-hidden="true">
                ·
              </Typography>
              <Typography variant="caption" color="text.secondary">
                .{activeFormatDef.extension}
              </Typography>
              <Typography variant="caption" color="text.secondary" aria-hidden="true">
                ·
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {activeFormatDef.supportsTransparency ? 'Con transparencia' : 'Fondo sólido'}
              </Typography>
              <Typography variant="caption" color="text.secondary" aria-hidden="true">
                ·
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: activeFormatDef.supportsAnimation ? 'success.light' : 'text.secondary', fontWeight: activeFormatDef.supportsAnimation ? 600 : 400 }}
              >
                {activeFormatDef.supportsAnimation ? 'Admite animación GIF' : 'Formato estático'}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ width: '100%', fontSize: '0.82rem', mt: 0.25 }}>
                {activeFormatDef.shortDesc}
              </Typography>
            </Box>
          </Grid>

          {/* Parameters & Execution Column */}
          <Grid
            item
            xs={12}
            lg={4}
            sx={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 2,
              borderLeft: { lg: '1px solid rgba(255, 255, 255, 0.08)' },
              pl: { lg: 3 },
            }}
          >
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {/* Quality slider */}
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>
                    {globalFormat === 'gif' ? 'Densidad de paleta GIF' : 'Calidad de compresión'}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="primary.main"
                    sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}
                  >
                    {activeFormatDef.supportsQuality ? `${globalQuality}%` : 'Sin pérdidas'}
                  </Typography>
                </Box>
                <Slider
                  id="converter-quality-slider"
                  value={globalQuality}
                  disabled={!activeFormatDef.supportsQuality}
                  min={20}
                  max={100}
                  step={5}
                  onChange={(_, val) => handleGlobalQualityChange(val as number)}
                  valueLabelDisplay="auto"
                  size="small"
                />
              </Box>

              {/* Preserve GIF Animation Switch */}
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  bgcolor: 'rgba(255, 255, 255, 0.025)',
                  border: '1px solid rgba(255, 255, 255, 0.07)',
                }}
              >
                <FormControlLabel
                  control={
                    <Switch
                      id="preserve-gif-animation-switch"
                      checked={preserveGifAnimation}
                      onChange={(e) => handlePreserveAnimationChange(e.target.checked)}
                      color="primary"
                    />
                  }
                  label={
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.25 }}>
                        Respetar animación de GIF
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                        Convierte GIF animado a PNG animado (APNG), WebP animado o GIF sin perder fotogramas.
                      </Typography>
                    </Box>
                  }
                  sx={{ m: 0, alignItems: 'flex-start' }}
                />
              </Box>

              {/* Background fill picker for non-alpha targets */}
              {!activeFormatDef.supportsTransparency && (
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>
                    Color de relleno para transparencia
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    <input
                      id="solid-bg-color-picker"
                      aria-label="Color de fondo para formatos sin transparencia"
                      type="color"
                      value={bgColor}
                      onChange={(e) => handleBgColorChange(e.target.value)}
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 6,
                        border: '1px solid rgba(255, 255, 255, 0.2)',
                        cursor: 'pointer',
                        background: 'none',
                      }}
                    />
                    <Typography variant="caption" sx={{ fontFamily: 'monospace', fontVariantNumeric: 'tabular-nums' }}>
                      {bgColor.toUpperCase()}
                    </Typography>
                  </Box>
                </Box>
              )}
            </Box>

            {/* Primary CTA + ZIP Export */}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, pt: 1 }}>
              <Button
                id="convert-all-button"
                variant="contained"
                color="primary"
                fullWidth={completedCount === 0}
                disabled={files.length === 0 || isConvertingAll}
                onClick={handleConvertAll}
                startIcon={<TransformIcon />}
                sx={{ flex: 1, minHeight: 44, fontWeight: 700, whiteSpace: 'nowrap' }}
              >
                {isConvertingAll
                  ? 'Procesando...'
                  : pendingCount > 0
                    ? `Convertir (${pendingCount})`
                    : `Convertir Todo (${files.length})`}
              </Button>
              {completedCount > 0 && (
                <Button
                  id="download-zip-button"
                  variant="outlined"
                  color="success"
                  disabled={isZipping}
                  onClick={handleDownloadZip}
                  startIcon={<ArchiveIcon />}
                  sx={{ minHeight: 44, fontWeight: 700, whiteSpace: 'nowrap' }}
                >
                  {isZipping ? 'Empaquetando...' : `ZIP (${completedCount})`}
                </Button>
              )}
            </Box>
          </Grid>
        </Grid>
      </Paper>

      {/* Contextual Notice if Animated GIF is Queued with Static Output */}
      {hasAnyGifQueued && !activeFormatDef.supportsAnimation && (
        <Alert severity="info" sx={{ mb: 3, borderRadius: 2.5 }}>
          Has elegido <strong>{activeFormatDef.label}</strong>, que no admite animación multipágina. Para conservar la
          animación de tus archivos GIF, selecciona <strong>WEBP</strong>, <strong>PNG</strong> (genera APNG),{' '}
          <strong>APNG</strong> o <strong>GIF</strong>.
        </Alert>
      )}

      {/* Drag & Drop Area */}
      <Paper
        variant="outlined"
        id="converter-dropzone"
        role="button"
        tabIndex={0}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          addFiles(Array.from(e.dataTransfer.files));
        }}
        sx={{
          p: { xs: 3, sm: 4 },
          mb: 4,
          textAlign: 'center',
          borderStyle: 'dashed',
          borderWidth: 2,
          borderColor: 'rgba(255, 255, 255, 0.16)',
          bgcolor: 'rgba(255, 255, 255, 0.02)',
          cursor: 'pointer',
          borderRadius: 3,
          transition: 'border-color 0.2s ease, background-color 0.2s ease',
          '&:hover, &:focus-visible': {
            borderColor: 'primary.main',
            bgcolor: 'rgba(59, 130, 246, 0.06)',
            outline: '2px solid',
            outlineColor: 'primary.light',
            outlineOffset: '2px',
          },
        }}
      >
        <input
          id="converter-file-input"
          ref={fileInputRef}
          type="file"
          multiple
          accept={SUPPORTED_INPUT_ACCEPT}
          style={{ display: 'none' }}
          onChange={(e) => {
            addFiles(Array.from(e.target.files || []));
            e.target.value = '';
          }}
        />
        <UploadFileIcon sx={{ fontSize: 42, color: 'primary.main', mb: 1 }} />
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
          Arrastra tus imágenes aquí o haz clic para seleccionar archivos
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Entrada admitida: PNG, APNG, JPG, WebP, GIF animado, AVIF, SVG, ICO, BMP, TGA, TIFF, QOI y PPM/PGM
        </Typography>
      </Paper>

      {/* Empty State vs Processing Queue */}
      {files.length === 0 ? (
        <Paper
          variant="outlined"
          sx={{
            p: 3.5,
            mb: 4,
            borderRadius: 3,
            bgcolor: 'rgba(255, 255, 255, 0.015)',
            borderColor: 'rgba(255, 255, 255, 0.07)',
            textAlign: 'center',
          }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
            No hay archivos en cola todavía
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 600, mx: 'auto', mb: 2 }}>
            Añade una o varias imágenes arriba. Podrás cambiar el formato global o personalizar cada archivo de forma
            individual antes de convertir y descargar en lote.
          </Typography>
          <Button
            variant="outlined"
            size="small"
            onClick={() => fileInputRef.current?.click()}
            sx={{ minHeight: 44, px: 2.5, fontWeight: 600 }}
          >
            Explorar imágenes del dispositivo
          </Button>
        </Paper>
      ) : (
        <Paper
          variant="outlined"
          sx={{
            mb: 4,
            borderRadius: 3,
            bgcolor: 'background.paper',
            borderColor: 'rgba(255, 255, 255, 0.08)',
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              p: 2,
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 1.5,
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
              Cola de Conversión ({files.length} {files.length === 1 ? 'archivo' : 'archivos'})
            </Typography>
            <Button
              id="clear-queue-button"
              size="small"
              variant="text"
              color="error"
              onClick={clearAll}
              startIcon={<DeleteIcon />}
              sx={{ minHeight: 40 }}
            >
              Limpiar Lista
            </Button>
          </Box>

          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Archivo Fuente</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Destino</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Original</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Resultante</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Diferencia</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Estado</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">
                    Acciones
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {files.map((item) => {
                  const hasReduction = item.convertedSize !== undefined && item.convertedSize < item.originalSize;
                  const diffPercent =
                    item.convertedSize !== undefined && item.originalSize > 0
                      ? Math.round(((item.originalSize - item.convertedSize) / item.originalSize) * 100)
                      : null;

                  return (
                    <TableRow key={item.id} hover>
                      <TableCell sx={{ maxWidth: 260 }}>
                        <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                          {item.file.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          {item.isGifInput ? 'GIF' : item.file.type || 'Imagen'}
                          {item.width && item.height ? ` · ${item.width}×${item.height} px` : ''}
                          {item.frameCount && item.frameCount > 1 ? ` · ${item.frameCount} fotogramas` : ''}
                        </Typography>
                        {item.note && (
                          <Typography variant="caption" color="info.light" sx={{ display: 'block', mt: 0.25 }}>
                            {item.note}
                          </Typography>
                        )}
                        {item.errorMsg && (
                          <Typography variant="caption" color="error.light" sx={{ display: 'block', mt: 0.25 }}>
                            {item.errorMsg}
                          </Typography>
                        )}
                      </TableCell>

                      <TableCell>
                        <FormControl size="small" sx={{ minWidth: 112 }}>
                          <Select
                            aria-label={`Formato destino para ${item.file.name}`}
                            value={item.targetFormat}
                            disabled={item.status === 'converting'}
                            onChange={(e) => applyRowFormat(item.id, e.target.value as OutputFormatId)}
                            sx={{ fontSize: '0.78rem', fontWeight: 700 }}
                          >
                            {FORMAT_DEFINITIONS.map((def) => (
                              <MenuItem key={def.id} value={def.id} sx={{ fontSize: '0.82rem' }}>
                                {def.id.toUpperCase()}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </TableCell>

                      <TableCell
                        sx={{
                          fontFamily: 'monospace',
                          fontVariantNumeric: 'tabular-nums',
                          color: 'text.secondary',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatBytes(item.originalSize)}
                      </TableCell>

                      <TableCell
                        sx={{
                          fontFamily: 'monospace',
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.convertedSize !== undefined ? formatBytes(item.convertedSize) : 'Pendiente'}
                      </TableCell>

                      <TableCell sx={{ fontFamily: 'monospace', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        {diffPercent !== null ? (
                          <Typography
                            variant="caption"
                            sx={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              color: hasReduction ? 'success.light' : 'text.secondary',
                            }}
                          >
                            {hasReduction ? `-${diffPercent}%` : `+${Math.abs(diffPercent)}%`}
                          </Typography>
                        ) : (
                          <Typography variant="caption" color="text.secondary">
                            Sin calcular
                          </Typography>
                        )}
                      </TableCell>

                      <TableCell sx={{ minWidth: 140 }}>
                        {item.status === 'queued' && (
                          <Typography variant="caption" color="text.secondary">
                            En espera
                          </Typography>
                        )}
                        {item.status === 'converting' && (
                          <Box sx={{ width: 130 }}>
                            <LinearProgress
                              variant={item.progress > 0 ? 'determinate' : 'indeterminate'}
                              value={item.progress}
                              sx={{ borderRadius: 1, mb: 0.5 }}
                            />
                            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', fontSize: '0.68rem' }}>
                              {item.stageText || 'Procesando...'}
                            </Typography>
                          </Box>
                        )}
                        {item.status === 'done' && (
                          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6, color: 'success.light' }}>
                            <CheckCircleIcon sx={{ fontSize: 16 }} />
                            <Typography variant="caption" sx={{ fontWeight: 700 }}>
                              {item.isAnimatedOutput ? 'Animado' : 'Listo'}
                            </Typography>
                          </Box>
                        )}
                        {item.status === 'error' && (
                          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6, color: 'error.light' }}>
                            <ErrorIcon sx={{ fontSize: 16 }} />
                            <Typography variant="caption" sx={{ fontWeight: 700 }}>
                              Error
                            </Typography>
                          </Box>
                        )}
                      </TableCell>

                      <TableCell align="right">
                        <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
                          {item.status === 'done' && item.previewUrl && (
                            <Tooltip title="Vista previa comparativa">
                              <IconButton
                                aria-label={`Vista previa de ${item.outputName}`}
                                size="small"
                                color="info"
                                onClick={() => setPreviewItem(item)}
                                sx={{ minWidth: 36, minHeight: 36 }}
                              >
                                <PreviewIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {item.status === 'done' && item.convertedBlob && (
                            <Tooltip title="Descargar archivo">
                              <IconButton
                                aria-label={`Descargar ${item.outputName}`}
                                size="small"
                                color="primary"
                                onClick={() => handleDownloadSingle(item)}
                                sx={{ minWidth: 36, minHeight: 36 }}
                              >
                                <DownloadIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Tooltip title="Eliminar de la cola">
                            <IconButton
                              aria-label={`Eliminar ${item.file.name}`}
                              size="small"
                              color="default"
                              onClick={() => removeFile(item.id)}
                              sx={{ minWidth: 36, minHeight: 36 }}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* Technical & Format Guide */}
      <Box sx={{ mb: 6 }} id="format-technical-guide">
        <Grid container spacing={3}>
          <Grid item xs={12} md={4}>
            <Paper
              variant="outlined"
              sx={{
                p: 3,
                height: '100%',
                borderRadius: 3,
                bgcolor: 'background.paper',
                borderColor: 'rgba(255, 255, 255, 0.08)',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <AnimationIcon color="primary" />
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  GIF a APNG y WebP Animado
                </Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                Cuando cargas un GIF animado y eliges PNG, APNG o WebP, el motor extrae cada fotograma con sus métodos
                de descarte y retardos originales para ensamblar un archivo multipágina real sin aplanarlo en una sola
                imagen estática.
              </Typography>
            </Paper>
          </Grid>

          <Grid item xs={12} md={4}>
            <Paper
              variant="outlined"
              sx={{
                p: 3,
                height: '100%',
                borderRadius: 3,
                bgcolor: 'background.paper',
                borderColor: 'rgba(255, 255, 255, 0.08)',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <ExtensionIcon color="success" />
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  Formatos Especiales Incluidos
                </Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                Incluye codificadores nativos en TypeScript para TGA (texturas 3D con alfa), TIFF archivístico, QOI
                (compresión rápida sin pérdidas), Netpbm PPM P6, BMP clásico, iconos multi-tamaño ICO y envoltorios SVG.
              </Typography>
            </Paper>
          </Grid>

          <Grid item xs={12} md={4}>
            <Paper
              variant="outlined"
              sx={{
                p: 3,
                height: '100%',
                borderRadius: 3,
                bgcolor: 'background.paper',
                borderColor: 'rgba(255, 255, 255, 0.08)',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <SecurityIcon color="secondary" />
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  Procesamiento Local en Navegador
                </Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                Toda la decodificación binaria y el empaquetado de contenedores RIFF, PNG y TIFF ocurre en la memoria de
                tu equipo. Ninguna imagen se sube a servidores externos.
              </Typography>
            </Paper>
          </Grid>
        </Grid>
      </Box>

      {/* Lower Ad Placeholder */}
      <Box sx={{ mt: 4 }}>
        <AdPlaceholder type="horizontal" label="Inferior" />
      </Box>

      {/* Preview Dialog */}
      <Dialog
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            bgcolor: 'background.paper',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: 3,
          },
        }}
      >
        {previewItem && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pr: 2 }}>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                  Vista Previa: {previewItem.outputName}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {previewItem.width}×{previewItem.height} px · {formatBytes(previewItem.originalSize)} a{' '}
                  {previewItem.convertedSize !== undefined ? formatBytes(previewItem.convertedSize) : ''}
                  {previewItem.isAnimatedOutput ? ` · ${previewItem.frameCount} fotogramas animados` : ''}
                </Typography>
              </Box>
              <IconButton onClick={() => setPreviewItem(null)} aria-label="Cerrar vista previa">
                <CloseIcon />
              </IconButton>
            </DialogTitle>
            <Divider />
            <DialogContent>
              <Grid container spacing={2}>
                {previewItem.originalUrl && (
                  <Grid item xs={12} md={6}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 1 }}>
                      Original ({formatBytes(previewItem.originalSize)})
                    </Typography>
                    <Box
                      sx={{
                        p: 2,
                        borderRadius: 2,
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        backgroundImage:
                          'linear-gradient(45deg, #1a2234 25%, transparent 25%), linear-gradient(-45deg, #1a2234 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1a2234 75%), linear-gradient(-45deg, transparent 75%, #1a2234 75%)',
                        backgroundSize: '16px 16px',
                        backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                        backgroundColor: '#111827',
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        minHeight: 220,
                      }}
                    >
                      <img
                        src={previewItem.originalUrl}
                        alt={`Original ${previewItem.file.name}`}
                        style={{ maxWidth: '100%', maxHeight: 320, objectFit: 'contain' }}
                      />
                    </Box>
                  </Grid>
                )}
                {previewItem.previewUrl && (
                  <Grid item xs={12} md={previewItem.originalUrl ? 6 : 12}>
                    <Typography variant="caption" color="primary.light" sx={{ fontWeight: 700, display: 'block', mb: 1 }}>
                      Resultado {FORMAT_MAP[previewItem.targetFormat].id.toUpperCase()} (
                      {previewItem.convertedSize !== undefined ? formatBytes(previewItem.convertedSize) : ''})
                    </Typography>
                    <Box
                      sx={{
                        p: 2,
                        borderRadius: 2,
                        border: '1px solid rgba(59, 130, 246, 0.25)',
                        backgroundImage:
                          'linear-gradient(45deg, #1a2234 25%, transparent 25%), linear-gradient(-45deg, #1a2234 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1a2234 75%), linear-gradient(-45deg, transparent 75%, #1a2234 75%)',
                        backgroundSize: '16px 16px',
                        backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                        backgroundColor: '#111827',
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        minHeight: 220,
                      }}
                    >
                      <img
                        src={previewItem.previewUrl}
                        alt={`Convertido ${previewItem.outputName}`}
                        style={{ maxWidth: '100%', maxHeight: 320, objectFit: 'contain' }}
                      />
                    </Box>
                  </Grid>
                )}
              </Grid>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setPreviewItem(null)} color="inherit">
                Cerrar
              </Button>
              <Button
                variant="contained"
                startIcon={<DownloadIcon />}
                onClick={() => handleDownloadSingle(previewItem)}
              >
                Descargar {previewItem.outputName}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Snackbar */}
      <Snackbar
        open={toast.open}
        autoHideDuration={3500}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setToast((prev) => ({ ...prev, open: false }))}
          severity={toast.severity}
          variant="filled"
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Container>
  );
};

export default ImageFormatConverter;
