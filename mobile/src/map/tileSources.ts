// Kachelquellen liegen im gemeinsamen Paket (App und Web).
export {
  buildCustomWmsUrl,
  isValidTileTemplate,
  isValidXyzTemplate,
  parseCustomWmsUrl,
  resolveTileSource,
  splitCustomWmsInput,
  STATE_DOP_SOURCES,
  TILE_SOURCES,
  tileUrl,
  type ParsedCustomWms,
  type TileSource,
} from '@pomokat/shared';
