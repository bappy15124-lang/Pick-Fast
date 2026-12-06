import { useMemo, useState } from 'react';
import {
  Clock,
  Flame,
  Heart,
  Minus,
  Plus,
  ShoppingCart,
  Star,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { clampString, formatCurrency, roundCurrency } from '../../lib/validation';
import { MenuAddon, MenuItem, MenuVariant, Restaurant } from '../../types/domain';
import { PrimaryButton } from '../ui/DesignSystem';

interface FoodDetailModalProps {
  restaurant: Restaurant;
  item: MenuItem;
  isFavoriteFood: boolean;
  canOrder: boolean;
  onToggleFavoriteFood: () => void;
  onAddCustomizedToCart: (payload: {
    restaurant: Restaurant;
    item: MenuItem;
    quantity: number;
    selectedVariant?: MenuVariant;
    selectedAddons: MenuAddon[];
    spiceLevel?: string;
    notes?: string;
  }) => void;
  onClose: () => void;
}

export function FoodDetailModal({
  restaurant,
  item,
  isFavoriteFood,
  canOrder,
  onToggleFavoriteFood,
  onAddCustomizedToCart,
  onClose,
}: FoodDetailModalProps) {
  const variants = item.variants ?? [];
  const addons = item.addons ?? [];
  const spiceLevels = item.spiceLevels ?? [];

  const [selectedVariant, setSelectedVariant] = useState<MenuVariant | undefined>(
    variants[0]
  );
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [spiceLevel, setSpiceLevel] = useState<string | undefined>(spiceLevels[0]);
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');

  const basePrice = item.discountPrice && item.discountPrice < item.price ? item.discountPrice : item.price;

  const selectedAddons = useMemo(
    () => addons.filter((a) => selectedAddonIds.includes(a.id)),
    [addons, selectedAddonIds]
  );

  const unitPrice = roundCurrency(
    basePrice +
      (selectedVariant?.priceDelta ?? 0) +
      selectedAddons.reduce((sum, a) => sum + a.price, 0)
  );
  const totalPrice = roundCurrency(unitPrice * quantity);

  const toggleAddon = (id: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg max-h-[92vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl border border-[#F0DCDC]">
        {/* Header Photo */}
        <div className="relative h-48 bg-[#2A080A] shrink-0">
          {item.imageUrl || restaurant.imageUrl ? (
            <img
              src={item.imageUrl || restaurant.imageUrl}
              alt={item.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-white/60">
              <UtensilsCrossed className="w-10 h-10" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
          <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close food details"
              className="w-10 h-10 rounded-full bg-white text-[#171717] flex items-center justify-center shadow-md cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onToggleFavoriteFood}
              aria-label="Toggle favorite food"
              className="w-10 h-10 rounded-full bg-white text-[#E9232E] flex items-center justify-center shadow-md cursor-pointer"
            >
              <Heart className={`w-5 h-5 ${isFavoriteFood ? 'fill-[#E9232E]' : 'text-[#777777]'}`} />
            </button>
          </div>
          <div className="absolute bottom-3 left-4 right-4 text-white flex items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF8A24]">
                {item.category}
              </span>
              <h3 className="font-display text-xl font-extrabold leading-tight">{item.name}</h3>
            </div>
            {item.rating && (
              <span className="inline-flex items-center gap-1 text-xs font-bold bg-black/50 px-2.5 py-1 rounded-xl shrink-0">
                <Star className="w-3.5 h-3.5 fill-[#FF8A24] text-[#FF8A24]" />
                {item.rating.toFixed(1)}
              </span>
            )}
          </div>
        </div>

        {/* Scrollable Details & Customizations */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <span className="font-mono-nums text-xl font-extrabold text-[#E9232E]">
                {formatCurrency(basePrice)}
              </span>
              {item.discountPrice && item.discountPrice < item.price && (
                <span className="font-mono-nums text-sm text-[#777777] line-through">
                  {formatCurrency(item.price)}
                </span>
              )}
            </div>
            {item.prepTimeMin && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#777777] font-mono-nums">
                <Clock className="w-3.5 h-3.5 text-[#E9232E]" />
                {item.prepTimeMin} min prep
              </span>
            )}
          </div>

          {item.description && (
            <p className="text-xs sm:text-sm text-[#777777] leading-relaxed">{item.description}</p>
          )}

          {item.ingredients && (
            <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-3 text-xs">
              <span className="font-bold text-[#171717]">Ingredients: </span>
              <span className="text-[#777777]">{item.ingredients}</span>
            </div>
          )}

          {/* Variants */}
          {variants.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[#171717] uppercase tracking-wider">
                Choose Size / Option
              </p>
              <div className="space-y-2">
                {variants.map((v) => {
                  const selected = selectedVariant?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`w-full p-3 rounded-2xl border flex items-center justify-between text-xs font-semibold cursor-pointer ${
                        selected
                          ? 'bg-[#FFF8F8] border-[#E9232E] text-[#171717]'
                          : 'bg-white border-[#F0DCDC] text-[#171717]'
                      }`}
                    >
                      <span>{v.name}</span>
                      <span className="font-mono-nums text-[#E9232E]">
                        {v.priceDelta > 0 ? `+${formatCurrency(v.priceDelta)}` : 'Included'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Add-ons */}
          {addons.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[#171717] uppercase tracking-wider">
                Add Extras (Optional)
              </p>
              <div className="space-y-2">
                {addons.map((addon) => {
                  const checked = selectedAddonIds.includes(addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => toggleAddon(addon.id)}
                      className={`w-full p-3 rounded-2xl border flex items-center justify-between text-xs font-semibold cursor-pointer ${
                        checked
                          ? 'bg-[#FFF8F8] border-[#E9232E] text-[#171717]'
                          : 'bg-white border-[#F0DCDC] text-[#171717]'
                      }`}
                    >
                      <span>{addon.name}</span>
                      <span className="font-mono-nums text-[#16A34A]">
                        +{formatCurrency(addon.price)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Spice Levels */}
          {spiceLevels.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[#171717] uppercase tracking-wider inline-flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-[#FF8A24]" />
                Spice Level
              </p>
              <div className="flex flex-wrap gap-2">
                {spiceLevels.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSpiceLevel(lvl)}
                    className={`min-h-[36px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      spiceLevel === lvl
                        ? 'bg-[#E9232E] text-white border-[#E9232E]'
                        : 'bg-[#FFF8F8] text-[#171717] border-[#F0DCDC]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Special Kitchen Instructions */}
          <div>
            <label className="block text-xs font-bold text-[#171717] mb-1.5">
              Special Instructions (Optional)
            </label>
            <input
              type="text"
              maxLength={140}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="No onions, extra napkins, less oil..."
              className="w-full min-h-[42px] px-3.5 border border-[#F0DCDC] rounded-xl text-xs text-[#171717]"
            />
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="p-4 border-t border-[#F0DCDC] bg-white flex items-center gap-3 shrink-0">
          <div className="inline-flex items-center border border-[#F0DCDC] rounded-xl bg-[#FFF8F8] p-1">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Decrease quantity"
              className="w-9 h-9 rounded-lg bg-white text-[#E9232E] flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-8 text-center text-sm font-bold text-[#171717] font-mono-nums">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(20, q + 1))}
              aria-label="Increase quantity"
              className="w-9 h-9 rounded-lg bg-[#E9232E] text-white flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <PrimaryButton
            fullWidth
            disabled={!canOrder || !item.isAvailable}
            onClick={() => {
              onAddCustomizedToCart({
                restaurant,
                item,
                quantity,
                selectedVariant,
                selectedAddons,
                spiceLevel,
                notes: clampString(notes, 140) || undefined,
              });
              onClose();
            }}
          >
            <ShoppingCart className="w-4 h-4" />
            <span>
              {!item.isAvailable
                ? 'Sold Out'
                : !canOrder
                ? 'Restaurant Unavailable'
                : `Add · ${formatCurrency(totalPrice)}`}
            </span>
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
