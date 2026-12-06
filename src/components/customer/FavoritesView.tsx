import { useState } from 'react';
import { Heart, Trash2, UtensilsCrossed } from 'lucide-react';
import { formatCurrency } from '../../lib/validation';
import { Restaurant, UserFavorite } from '../../types/domain';
import { EmptyStateCard, PrimaryButton } from '../ui/DesignSystem';
import { RestaurantCard } from './BrowseRestaurants';

interface FavoritesViewProps {
  restaurants: Restaurant[];
  favorites: UserFavorite[];
  onToggleFavoriteRestaurant: (restaurant: Restaurant) => void;
  onRemoveFavoriteDoc: (favId: string) => void;
  onSelectRestaurant: (restaurant: Restaurant) => void;
  onBrowseHome: () => void;
}

export function FavoritesView({
  restaurants,
  favorites,
  onToggleFavoriteRestaurant,
  onRemoveFavoriteDoc,
  onSelectRestaurant,
  onBrowseHome,
}: FavoritesViewProps) {
  const [tab, setTab] = useState<'restaurants' | 'foods'>('restaurants');

  const favRestIds = favorites
    .filter((f) => f.targetType === 'restaurant')
    .map((f) => f.targetId);
  const favRestaurants = restaurants.filter((r) => favRestIds.includes(r.id));
  const favFoods = favorites.filter((f) => f.targetType === 'food');

  if (favorites.length === 0) {
    return (
      <EmptyStateCard
        icon={<Heart className="w-6 h-6" />}
        title="No favorites saved yet"
        description="Save your favorite Alamdanga restaurants and dishes for quick reordering anytime."
        action={<PrimaryButton onClick={onBrowseHome}>Browse Restaurants</PrimaryButton>}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-[#171717]">Saved Favorites</h2>
          <p className="text-xs text-[#777777] mt-0.5">
            Synced across your devices via Firebase
          </p>
        </div>

        <div className="inline-flex bg-white border border-[#F0DCDC] rounded-xl p-1">
          <button
            type="button"
            onClick={() => setTab('restaurants')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'restaurants' ? 'bg-[#E9232E] text-white' : 'text-[#777777]'
            }`}
          >
            Restaurants ({favRestaurants.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('foods')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'foods' ? 'bg-[#E9232E] text-white' : 'text-[#777777]'
            }`}
          >
            Dishes ({favFoods.length})
          </button>
        </div>
      </div>

      {tab === 'restaurants' ? (
        favRestaurants.length === 0 ? (
          <EmptyStateCard
            icon={<Heart className="w-6 h-6" />}
            title="No favorite restaurants"
            description="Tap the heart icon on any restaurant card."
            action={<PrimaryButton onClick={onBrowseHome}>Explore Kitchens</PrimaryButton>}
          />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {favRestaurants.map((restaurant) => (
              <RestaurantCard
                key={restaurant.id}
                restaurant={restaurant}
                isFavorite
                onToggleFavorite={() => onToggleFavoriteRestaurant(restaurant)}
                onSelect={() => onSelectRestaurant(restaurant)}
              />
            ))}
          </div>
        )
      ) : favFoods.length === 0 ? (
        <EmptyStateCard
          icon={<UtensilsCrossed className="w-6 h-6" />}
          title="No favorite dishes yet"
          description="Open any food item details and tap the heart button to bookmark your favorite meal."
          action={<PrimaryButton onClick={onBrowseHome}>Explore Menus</PrimaryButton>}
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {favFoods.map((food) => {
            const parent = restaurants.find((r) => r.id === food.restaurantId);
            return (
              <div
                key={food.id}
                className="bg-white border border-[#F0DCDC] rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => parent && onSelectRestaurant(parent)}
                  className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                >
                  <div className="w-16 h-16 rounded-xl bg-[#FFF8F8] overflow-hidden shrink-0 border border-[#F0DCDC]">
                    {food.imageUrl ? (
                      <img
                        src={food.imageUrl}
                        alt={food.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#E9232E]">
                        <UtensilsCrossed className="w-5 h-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-[#171717] truncate">
                      {food.name}
                    </p>
                    {parent && (
                      <p className="text-xs text-[#777777] truncate">{parent.name}</p>
                    )}
                    {typeof food.price === 'number' && (
                      <p className="text-xs font-mono-nums font-bold text-[#E9232E] mt-1">
                        {formatCurrency(food.price)}
                      </p>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveFavoriteDoc(food.id)}
                  aria-label="Remove favorite dish"
                  className="w-9 h-9 rounded-xl text-[#777777] hover:text-[#E9232E] hover:bg-[#FFF8F8] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
