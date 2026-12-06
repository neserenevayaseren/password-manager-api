import { useFavoriteActions, useIsFavorite } from '../favorites/FavoritesContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';

// Звёздочка «в избранное». Состояние (в избранном ли запись) берётся из контекста,
// а действие – dispatch через функции toggle; пропсы нужны только для самой записи.
export default function FavoriteButton({ item, withLabel = false }) {
  const isFav = useIsFavorite(item.id);
  const { toggle } = useFavoriteActions();
  const { t } = useSettings();
  const label = isFav ? t('fav.remove') : t('fav.add');

  return (
    <button type="button" className={isFav ? 'fav-btn on' : 'fav-btn'} aria-pressed={isFav}
            title={label} aria-label={label} onClick={() => toggle(item)}>
      {isFav ? '★' : '☆'}{withLabel && <span> {isFav ? t('fav.inFav') : t('fav.add')}</span>}
    </button>
  );
}
