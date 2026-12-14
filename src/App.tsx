import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Heart, ArrowLeft, Search, Star, Loader2, CheckCircle, X, ArrowDown, ArrowUp, Download, Settings, RefreshCw, Database } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
  defaultDropAnimationSideEffects,
  DragStartEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import skinsData from './data/skins.json';

// --- Types ---
interface Hero {
  key: string;
  name: string;
  portrait: string;
  role: string;
}

interface Skin {
  id: string;
  heroKey: string;
  heroName: string;
  name: string;
  imageUrl: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'Mythic';
  category?: string;
  price?: string;
}

// --- Data Generator for Skins ---
const getSkinsForHero = (hero: Hero): Skin[] => {
  const normalizedHeroName = hero.key.toLowerCase().replace(/[^a-z0-9]/g, '');
  const heroSkinsData = (skinsData as Record<string, any[]>)[normalizedHeroName] || [];
  
  if (heroSkinsData.length === 0) {
    return generateMockSkins(hero);
  }

  return heroSkinsData.map((skin) => {
    let rarity = skin.rarity;
    if (!rarity || !['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'].includes(rarity)) {
      rarity = 'Common';
    }
    return {
      id: getSkinId(hero.key, skin.name),
      heroKey: hero.key,
      heroName: hero.name,
      name: skin.name,
      imageUrl: skin.image,
      rarity: rarity as any,
      category: (skin.event || 'Uncategorized').trim(),
      price: skin.price
    };
  });
};

const generateMockSkins = (hero: Hero): Skin[] => {
  return [
    {
      id: `${hero.key}-classic`,
      heroKey: hero.key,
      heroName: hero.name,
      name: 'Classic',
      imageUrl: hero.portrait,
      rarity: 'Common',
      category: 'Default',
      price: 'Free'
    }
  ];
};

const getSkinId = (heroKey: string, skinName: string) => {
  return `${heroKey.toLowerCase()}-${skinName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
};

const syncSkinsWithData = (skins: Skin[]): Skin[] => {
  return skins.map(skin => {
    const normalizedHeroName = skin.heroKey.toLowerCase().replace(/[^a-z0-9]/g, '');
    const heroSkinsData = (skinsData as Record<string, any[]>)[normalizedHeroName] || [];
    const masterSkin = heroSkinsData.find(s => s.name.toLowerCase() === skin.name.toLowerCase());
    
    const newId = getSkinId(skin.heroKey, skin.name);
    
    if (masterSkin) {
      let rarity = masterSkin.rarity;
      if (!rarity || !['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'].includes(rarity)) {
        rarity = 'Common';
      }
      return {
        ...skin,
        id: newId,
        imageUrl: masterSkin.image,
        rarity: rarity as any,
        category: (masterSkin.event || 'Uncategorized').trim(),
        price: masterSkin.price
      };
    }
    return {
      ...skin,
      id: newId,
      category: (skin.category || 'Uncategorized').trim()
    };
  });
};

const RARITY_COLORS: Record<string, string> = {
  Common: 'border-zinc-600 shadow-zinc-900/50',
  Rare: 'border-sky-400 shadow-sky-400/20',
  Epic: 'border-fuchsia-400 shadow-fuchsia-400/20',
  Legendary: 'border-amber-400 shadow-amber-400/20',
  Mythic: 'border-white shadow-white/20',
};

interface SortableSkinItemProps {
  skin: Skin;
  globalRank: number;
  isOwned: boolean;
  isFavorited: boolean;
  onToggleOwned: (e: React.MouseEvent, skin: Skin) => void;
  onToggleFavorite: (e: React.MouseEvent, skin: Skin) => void;
  onRankChange: (skin: Skin, value: string) => void;
  onExpand: (skin: Skin) => void;
}

const SortableSkinItem: React.FC<SortableSkinItemProps> = ({
  skin,
  globalRank,
  isOwned,
  isFavorited,
  onToggleOwned,
  onToggleFavorite,
  onRankChange,
  onExpand
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: skin.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`group relative w-[calc(50%-6px)] sm:w-[calc(33.33%-8px)] md:w-[calc(25%-9px)] lg:w-[calc(16.66%-10px)] xl:w-[calc(12.5%-11px)] aspect-[3/4] bg-zinc-900 border-2 rounded-xl overflow-hidden transition-all duration-300 ${isDragging ? 'opacity-0 pointer-events-none' : `${RARITY_COLORS[skin.rarity] || 'border-zinc-800'} hover:scale-[1.02] shadow-lg`}`}
    >
      <div className="absolute inset-0 cursor-pointer" onClick={() => onExpand(skin)}>
        <img src={skin.imageUrl} alt={skin.name} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" referrerPolicy="no-referrer" />
      </div>

      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

      <div className="absolute top-1.5 left-1.5 z-10">
        <input 
          key={`${skin.id}-${globalRank}`}
          type="text" 
          defaultValue={globalRank}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              (e.target as HTMLInputElement).blur();
            }
          }}
          onBlur={(e) => {
            if (!e.target.value) {
              e.target.value = String(globalRank);
            } else {
              onRankChange(skin, e.target.value);
            }
          }}
          onPointerDown={(e) => e.stopPropagation()} // Prevent drag when interacting with input
          className="w-10 bg-zinc-950/80 backdrop-blur-md border border-zinc-800 rounded text-center text-[10px] py-0.5 focus:outline-none focus:border-orange-500 text-white font-bold"
        />
      </div>

      <div className="absolute top-1.5 right-1.5 flex flex-col gap-1.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={(e) => onToggleOwned(e, skin)}
          onPointerDown={(e) => e.stopPropagation()}
          className="p-1.5 rounded-full bg-zinc-950/80 backdrop-blur-md border border-white/10 hover:bg-zinc-800 transition-colors"
          title={isOwned ? "Remove from Owned" : "Mark as Owned"}
        >
          <CheckCircle className={`w-4 h-4 transition-colors ${isOwned ? 'text-emerald-500 fill-emerald-500/20' : 'text-white'}`} />
        </button>
        <button
          onClick={(e) => onToggleFavorite(e, skin)}
          onPointerDown={(e) => e.stopPropagation()}
          className="p-1.5 rounded-full bg-zinc-950/80 backdrop-blur-md border border-white/10 hover:bg-zinc-800 transition-colors"
          title="Remove from Favorites"
        >
          <Heart className="w-4 h-4 fill-orange-500 text-orange-500" />
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [selectedHero, setSelectedHero] = useState<Hero | null>(null);
  const [heroSkins, setHeroSkins] = useState<Skin[]>([]);
  const [expandedSkin, setExpandedSkin] = useState<Skin | null>(null);
  
  const [favorites, setFavorites] = useState<Skin[]>(() => {
    const saved = localStorage.getItem('ow-skin-wishlist'); // Keep key for migration
    if (saved) {
      const parsed = JSON.parse(saved);
      // Deduplicate by ID and also by Name+HeroKey to catch old ID duplicates
      const seen = new Set<string>();
      const filtered = parsed.filter((s: Skin) => {
        const key = `${s.heroKey}-${s.name.toLowerCase()}`;
        if (seen.has(s.id) || seen.has(key)) return false;
        seen.add(s.id);
        seen.add(key);
        return true;
      }).map((s: Skin) => ({
        ...s,
        id: getSkinId(s.heroKey, s.name),
        rarity: (s.rarity as string) === 'Uncategorized' || (s.rarity as string) === 'Common' ? 'Common' : s.rarity
      }));
      return syncSkinsWithData(filtered);
    }
    return [];
  });
  
  const [owned, setOwned] = useState<Skin[]>(() => {
    const saved = localStorage.getItem('ow-skin-owned');
    if (saved) {
      const parsed = JSON.parse(saved);
      const seen = new Set<string>();
      const filtered = parsed.filter((s: Skin) => {
        const key = `${s.heroKey}-${s.name.toLowerCase()}`;
        if (seen.has(s.id) || seen.has(key)) return false;
        seen.add(s.id);
        seen.add(key);
        return true;
      }).map((s: Skin) => ({
        ...s,
        id: getSkinId(s.heroKey, s.name),
        rarity: (s.rarity as string) === 'Common' ? 'Uncategorized' : s.rarity
      }));
      return syncSkinsWithData(filtered);
    }
    return [];
  });
  
  const [view, setView] = useState<'heroes' | 'skins' | 'favorites' | 'options'>('heroes');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRarity, setFilterRarity] = useState<string>('All');
  const [filterEvent, setFilterEvent] = useState<string>('All');
  const [selectedHeroFilter, setSelectedHeroFilter] = useState('All');
  const [categoryOverrides, setCategoryOverrides] = useState<Record<string, string>>(() => {
    const saved = localStorage.getItem('ow-skin-category-overrides');
    return saved ? JSON.parse(saved) : {};
  });
  const [filterCollection, setFilterCollection] = useState<'All' | 'Wishlisted' | 'Treasures' | 'Favorited' | 'Owned'>('All');
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState({ current: 0, total: 0 });
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const allSkins = useMemo(() => {
    const skins: Skin[] = [];
    const seen = new Set<string>();
    heroes.forEach(hero => {
      getSkinsForHero(hero).forEach(skin => {
        const key = `${skin.heroKey.toLowerCase()}-${skin.name.toLowerCase()}`;
        if (!seen.has(key)) {
          skins.push(skin);
          seen.add(key);
        }
      });
    });
    return syncSkinsWithData(skins);
  }, [heroes]);

  const getSkinsWithOverrides = useCallback((skins: Skin[]) => {
    return skins.map(skin => ({
      ...skin,
      category: (categoryOverrides[skin.id] || skin.category || 'Uncategorized').trim()
    }));
  }, [categoryOverrides]);

  const allEvents = useMemo(() => {
    const skinsWithOverrides = getSkinsWithOverrides(allSkins);
    const events = Array.from(new Set(skinsWithOverrides.map(s => {
      const cat = (s.category || 'Uncategorized').trim();
      if (!cat || cat.toLowerCase() === 'uncategorized') return 'Uncategorized';
      return cat;
    }))).sort();
    // Move 'Default' to the front if it exists
    const sortedEvents = events.filter(e => e !== 'Default' && e !== 'Uncategorized');
    if (events.includes('Uncategorized')) sortedEvents.unshift('Uncategorized');
    if (events.includes('Default')) sortedEvents.unshift('Default');
    return ['All', ...sortedEvents];
  }, [allSkins, getSkinsWithOverrides]);

  const allRarities = useMemo(() => {
    const r = Array.from(new Set(allSkins.map(s => s.rarity)));
    const order = ['Mythic', 'Legendary', 'Epic', 'Rare', 'Common'];
    return ['All', ...r.sort((a, b) => order.indexOf(a as string) - order.indexOf(b as string))];
  }, [allSkins]);

  // Migrate category overrides to new ID format
  useEffect(() => {
    let changed = false;
    const newOverrides = { ...categoryOverrides };
    Object.entries(categoryOverrides).forEach(([id, cat]) => {
      const parts = id.split('-');
      if (parts.length >= 2) {
        const heroPart = parts[0];
        const skinPart = parts.slice(1).join('-');
        const normalizedId = `${heroPart.toLowerCase()}-${skinPart.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
        
        if (normalizedId !== id) {
          newOverrides[normalizedId] = cat;
          delete newOverrides[id];
          changed = true;
        }
      }
    });
    if (changed) {
      setCategoryOverrides(newOverrides);
    }
  }, [categoryOverrides]);

  useEffect(() => {
    localStorage.setItem('ow-skin-category-overrides', JSON.stringify(categoryOverrides));
  }, [categoryOverrides]);

  useEffect(() => {
    const fetchHeroes = async () => {
      try {
        const res = await fetch('https://overfast-api.tekrop.fr/heroes');
        if (!res.ok) throw new Error('Failed to fetch heroes');
        const data = await res.json();
        setHeroes(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An error occurred');
      } finally {
        setLoading(false);
      }
    };
    fetchHeroes();
  }, []);

  // Reset filters when view changes
  useEffect(() => {
    setSearchQuery('');
    setFilterRarity('All');
    setFilterEvent('All');
    setFilterCollection('All');
  }, [view, selectedHero]);

  // Save favorites to LocalStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('ow-skin-wishlist', JSON.stringify(favorites));
  }, [favorites]);

  // Save owned to LocalStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('ow-skin-owned', JSON.stringify(owned));
  }, [owned]);

  const handleHeroClick = (hero: Hero) => {
    setSelectedHero(hero);
    // Use scraped skins data and sync it
    setHeroSkins(syncSkinsWithData(getSkinsForHero(hero)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleFavorite = (e: React.MouseEvent, skin: Skin) => {
    e.stopPropagation();
    
    // Find the base skin (without overrides) to keep the state clean
    const baseSkin = allSkins.find(s => s.id === skin.id) || skin;
    
    setFavorites(prev => {
      const exists = prev.find(s => s.id === baseSkin.id || (s.heroKey.toLowerCase() === baseSkin.heroKey.toLowerCase() && s.name.toLowerCase() === baseSkin.name.toLowerCase()));
      if (exists) {
        return prev.filter(s => s.id !== baseSkin.id && !(s.heroKey.toLowerCase() === baseSkin.heroKey.toLowerCase() && s.name.toLowerCase() === baseSkin.name.toLowerCase()));
      } else {
        return [baseSkin, ...prev];
      }
    });
  };

  // Migrate old category overrides to new casing
  useEffect(() => {
    let changed = false;
    const newOverrides = { ...categoryOverrides };
    Object.entries(newOverrides).forEach(([id, cat]) => {
      if (cat && typeof cat === 'string' && cat.toUpperCase() === 'UNCATEGORIZED') {
        if (cat !== 'Uncategorized') {
          newOverrides[id] = 'Uncategorized';
          changed = true;
        }
      }
    });
    if (changed) {
      setCategoryOverrides(newOverrides);
    }
  }, [categoryOverrides]);

  const toggleOwned = (e: React.MouseEvent, skin: Skin) => {
    e.stopPropagation();
    
    // Find the base skin (without overrides) to keep the state clean
    const baseSkin = allSkins.find(s => s.id === skin.id) || skin;
    
    setOwned(prev => {
      const exists = prev.find(s => s.id === baseSkin.id || (s.heroKey.toLowerCase() === baseSkin.heroKey.toLowerCase() && s.name.toLowerCase() === baseSkin.name.toLowerCase()));
      if (exists) {
        return prev.filter(s => s.id !== baseSkin.id && !(s.heroKey.toLowerCase() === baseSkin.heroKey.toLowerCase() && s.name.toLowerCase() === baseSkin.name.toLowerCase()));
      } else {
        return [...prev, baseSkin];
      }
    });
  };

  const exportData = () => {
    const data = {
      favorites,
      owned
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ow-skins-collection.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportZip = async () => {
    let skinsToExport: Skin[] = [];
    if (view === 'heroes') {
      skinsToExport = selectedHero ? filteredHeroSkins : [];
    } else if (view === 'skins') {
      skinsToExport = filteredAllSkins;
    } else if (view === 'favorites') {
      // For favorites, we export ALL favorites by default, or filtered if search is active
      skinsToExport = searchQuery ? filteredFavorites : favorites;
    }
    
    if (skinsToExport.length === 0) {
      alert("No skins visible to export.");
      return;
    }
    
    setExporting(true);
    setExportProgress({ current: 0, total: skinsToExport.length });
    
    try {
      const zip = new JSZip();
      const folder = zip.folder("ow-skins");
      
      let completed = 0;
      const promises = skinsToExport.map(async (skin, index) => {
        try {
          const response = await fetch(skin.imageUrl, {
            // Adding cache: 'no-cache' can sometimes help with stale CORS headers
            cache: 'no-cache'
          });
          
          if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
          
          const blob = await response.blob();
          
          // Determine extension from content-type or URL
          const contentType = response.headers.get('content-type');
          let extension = 'png';
          if (contentType) {
            if (contentType.includes('webp')) extension = 'webp';
            else if (contentType.includes('jpeg')) extension = 'jpg';
            else if (contentType.includes('png')) extension = 'png';
          } else {
            const urlExt = skin.imageUrl.split('.').pop()?.split(/[?#]/)[0];
            if (urlExt && ['png', 'jpg', 'jpeg', 'webp'].includes(urlExt.toLowerCase())) {
              extension = urlExt.toLowerCase() === 'jpeg' ? 'jpg' : urlExt.toLowerCase();
            }
          }

          const rank = view === 'favorites' ? (favorites.findIndex(s => s.id === skin.id) + 1) : (index + 1);
          const filename = `${String(rank).padStart(3, '0')}_${skin.heroName}_${skin.name.replace(/[^a-z0-9]/gi, '_')}.${extension}`;
          
          folder?.file(filename, blob);
        } catch (err) {
          console.error(`Failed to fetch image for ${skin.name}:`, err);
        } finally {
          completed++;
          setExportProgress(prev => ({ ...prev, current: completed }));
        }
      });
      
      await Promise.all(promises);
      
      const content = await zip.generateAsync({ type: "blob" });
      saveAs(content, `ow-skins-${view}-${new Date().toISOString().split('T')[0]}.zip`);
    } catch (err) {
      console.error("Failed to generate zip", err);
      alert("Failed to generate zip. This might be due to browser security restrictions (CORS) on some images.");
    } finally {
      setExporting(false);
      setExportProgress({ current: 0, total: 0 });
    }
  };

  const importData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        let importedFavs = 0;
        let importedOwned = 0;

        if (data.favorites && Array.isArray(data.favorites)) {
          setFavorites(syncSkinsWithData(data.favorites));
          importedFavs = data.favorites.length;
        }
        if (data.owned && Array.isArray(data.owned)) {
          setOwned(syncSkinsWithData(data.owned));
          importedOwned = data.owned.length;
        }
        
        alert(`Successfully imported ${importedFavs} favorites and ${importedOwned} owned skins.`);
      } catch (err) {
        console.error("Failed to parse JSON", err);
        alert("Failed to import data. Please ensure the file is a valid JSON exported from this app.");
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset input
  };

  const handleRankChange = (skin: Skin, newRankStr: string) => {
    let newRank: number;
    
    // Smart ordering: if user inputs "8.12", it calculates average (10)
    if (newRankStr.includes('.') || newRankStr.includes(',') || newRankStr.includes('-')) {
      const parts = newRankStr.split(/[.,-]/);
      if (parts.length >= 2) {
        const a = parseInt(parts[0], 10);
        const b = parseInt(parts[1], 10);
        if (!isNaN(a) && !isNaN(b)) {
          newRank = Math.round((a + b) / 2);
        } else {
          newRank = parseInt(newRankStr, 10);
        }
      } else {
        newRank = parseInt(newRankStr, 10);
      }
    } else {
      newRank = parseInt(newRankStr, 10);
    }

    if (isNaN(newRank) || newRank < 1) return;
    
    setFavorites(prev => {
      const targetIndex = Math.min(newRank - 1, prev.length - 1);
      const currentIndex = prev.findIndex(s => s.id === skin.id);
      if (currentIndex === targetIndex) return prev;
      
      const newFavorites = [...prev];
      newFavorites.splice(currentIndex, 1);
      newFavorites.splice(targetIndex, 0, skin);
      return newFavorites;
    });
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const [activeId, setActiveId] = useState<string | null>(null);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    
    if (!over || active.id === over.id) return;

    setFavorites(prev => {
      const sourceIndex = filteredFavorites.findIndex(s => s.id === active.id);
      const destinationIndex = filteredFavorites.findIndex(s => s.id === over.id);
      
      if (sourceIndex === -1 || destinationIndex === -1) return prev;

      const newFavorites = [...prev];
      const draggedSkin = filteredFavorites[sourceIndex];
      const targetSkin = filteredFavorites[destinationIndex];
      
      // Remove from old position
      const oldGlobalIndex = newFavorites.findIndex(s => s.id === draggedSkin.id);
      newFavorites.splice(oldGlobalIndex, 1);
      
      // Find new global index based on "average" logic if filtered
      const targetGlobalIndex = newFavorites.findIndex(s => s.id === targetSkin.id);
      
      let finalIndex = targetGlobalIndex;
      
      // If we are filtered, we apply the "average" logic
      const isFiltered = filteredFavorites.length !== prev.length;
      
      if (isFiltered) {
        if (destinationIndex > sourceIndex) {
          // Dropped AFTER targetSkin
          const nextVisibleSkin = filteredFavorites[destinationIndex + 1];
          if (nextVisibleSkin) {
            const nextGlobalIndex = newFavorites.findIndex(s => s.id === nextVisibleSkin.id);
            // Put it in the middle of target and next
            finalIndex = Math.floor((targetGlobalIndex + nextGlobalIndex) / 2) + 1;
          } else {
            finalIndex = targetGlobalIndex + 1;
          }
        } else {
          // Dropped BEFORE targetSkin
          const prevVisibleSkin = filteredFavorites[destinationIndex - 1];
          if (prevVisibleSkin) {
            const prevGlobalIndex = newFavorites.findIndex(s => s.id === prevVisibleSkin.id);
            // Put it in the middle of prev and target
            finalIndex = Math.floor((prevGlobalIndex + targetGlobalIndex) / 2) + 1;
          } else {
            finalIndex = targetGlobalIndex;
          }
        }
      } else {
        // Not filtered, standard move
        finalIndex = destinationIndex > sourceIndex ? targetGlobalIndex + 1 : targetGlobalIndex;
      }
      
      newFavorites.splice(finalIndex, 0, draggedSkin);
      return newFavorites;
    });
  };

  const filteredHeroes = heroes.filter(h => 
    h.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const sortSkins = (skins: Skin[]) => {
    const rarityOrder: Record<string, number> = { 'Common': 1, 'Rare': 2, 'Epic': 3, 'Legendary': 4, 'Mythic': 5 };
    return [...skins].sort((a, b) => {
      // Always sort by rarity desc, then name asc
      return rarityOrder[b.rarity] - rarityOrder[a.rarity] || a.name.localeCompare(b.name);
    });
  };

  const filterSkins = (skins: Skin[]) => {
    const skinsWithOverrides = getSkinsWithOverrides(skins);
    return skinsWithOverrides.filter(skin => {
      const matchesSearch = skin.name.toLowerCase().includes(searchQuery.toLowerCase()) || skin.heroName.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesRarity = filterRarity === 'All' || skin.rarity === filterRarity;
      
      const skinCategory = (skin.category || 'Uncategorized').trim();
      const matchesEvent = filterEvent === 'All' || skinCategory === filterEvent;
      
      const matchesHero = selectedHeroFilter === 'All' || skin.heroName === selectedHeroFilter;
      
      let matchesCollection = true;
      const isOwned = owned.some(s => s.id === skin.id || (s.heroKey === skin.heroKey && s.name.toLowerCase() === skin.name.toLowerCase()));
      const isFav = favorites.some(s => s.id === skin.id || (s.heroKey === skin.heroKey && s.name.toLowerCase() === skin.name.toLowerCase()));

      if (filterCollection === 'Owned') {
        matchesCollection = isOwned;
      } else if (filterCollection === 'Favorited') {
        matchesCollection = isFav;
      } else if (filterCollection === 'Wishlisted') {
        matchesCollection = isFav && !isOwned;
      } else if (filterCollection === 'Treasures') {
        matchesCollection = isFav && isOwned;
      }
      
      return matchesSearch && matchesRarity && matchesEvent && matchesHero && matchesCollection;
    });
  };

  const filteredHeroSkins = sortSkins(filterSkins(heroSkins));
  const filteredAllSkins = sortSkins(filterSkins(allSkins));
  const filteredFavorites = filterSkins(favorites);

  const renderFilters = (skins: Skin[], showCollectionFilter: boolean = false, useGlobalOptions: boolean = false) => {
    const collectionOptions = ['All', 'Wishlisted', 'Treasures', 'Favorited', 'Owned'];
    
    const rarityOrder = ['Mythic', 'Legendary', 'Epic', 'Rare', 'Common'];
    const rarities = useGlobalOptions ? allRarities : ['All', ...Array.from(new Set(skins.map(s => s.rarity))).sort((a, b) => rarityOrder.indexOf(a as string) - rarityOrder.indexOf(b as string))];
    
    const skinsWithOverrides = getSkinsWithOverrides(skins);
    const localEvents = Array.from(new Set(skinsWithOverrides.map(s => {
      const cat = (s.category || 'Uncategorized').trim();
      if (!cat || cat.toLowerCase() === 'uncategorized') return 'Uncategorized';
      return cat;
    }))).sort();
    const sortedLocalEvents = localEvents.filter(e => e !== 'Default' && e !== 'Uncategorized');
    if (localEvents.includes('Uncategorized')) sortedLocalEvents.unshift('Uncategorized');
    if (localEvents.includes('Default')) sortedLocalEvents.unshift('Default');
    const events = useGlobalOptions ? allEvents : ['All', ...sortedLocalEvents];

    const heroOptions = ['All', ...Array.from(new Set(skins.map(s => s.heroName))).sort()];
    
    return (
      <div className="flex flex-wrap gap-4">
        {showCollectionFilter && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-zinc-400">Hero:</span>
            <select 
              value={selectedHeroFilter}
              onChange={(e) => setSelectedHeroFilter(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/50"
            >
              {heroOptions.map(hero => (
                <option key={hero} value={hero}>{hero}</option>
              ))}
            </select>
          </div>
        )}
        <div className="flex items-center gap-2">
          <span className="text-sm text-zinc-400">Rarity:</span>
          <select 
            value={filterRarity} 
            onChange={(e) => setFilterRarity(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/50"
          >
            {rarities.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-zinc-400">Category:</span>
          <select 
            value={filterEvent} 
            onChange={(e) => setFilterEvent(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/50"
          >
            {events.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
        {showCollectionFilter && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-zinc-400">Collection:</span>
            <select 
              value={filterCollection} 
              onChange={(e) => setFilterCollection(e.target.value as any)}
              className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/50"
            >
              {collectionOptions.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-orange-500/30">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-zinc-950/80 backdrop-blur-md border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div 
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => { setView('heroes'); setSelectedHero(null); }}
          >
            <div className="w-8 h-8 bg-orange-500 rounded-full flex items-center justify-center">
              <Star className="w-5 h-5 text-zinc-950 fill-current" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">OW Skins</h1>
          </div>
          
          <nav className="flex items-center gap-4">
            <button 
              onClick={() => { setView('heroes'); setSelectedHero(null); }}
              className={`text-sm font-medium transition-colors ${view === 'heroes' && !selectedHero ? 'text-orange-500' : 'text-zinc-400 hover:text-zinc-100'}`}
            >
              Heroes
            </button>
            <button 
              onClick={() => { setView('skins'); setSelectedHero(null); }}
              className={`text-sm font-medium transition-colors ${view === 'skins' ? 'text-orange-500' : 'text-zinc-400 hover:text-zinc-100'}`}
            >
              Skins
            </button>
            <button 
              onClick={() => { setView('favorites'); setSelectedHero(null); }}
              className={`text-sm font-medium transition-colors flex items-center gap-1.5 ${view === 'favorites' ? 'text-orange-500' : 'text-zinc-400 hover:text-zinc-100'}`}
            >
              <Heart className={`w-4 h-4 ${view === 'favorites' ? 'fill-current' : ''}`} />
              Favorites ({favorites.length})
            </button>
            <button 
              onClick={() => { setView('options'); setSelectedHero(null); }}
              className={`text-sm font-medium transition-colors flex items-center gap-1.5 ${view === 'options' ? 'text-orange-500' : 'text-zinc-400 hover:text-zinc-100'}`}
            >
              <Settings className="w-4 h-4" />
              Options
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
            <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
            <p className="text-zinc-400 animate-pulse">Loading heroes...</p>
          </div>
        ) : error ? (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-6 text-center max-w-md mx-auto mt-12">
            <p className="text-red-400 font-medium">{error}</p>
            <button 
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-sm transition-colors"
            >
              Try Again
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {view === 'heroes' && !selectedHero && (
              <motion.div 
                key="heroes-view"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-8"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-3xl font-bold tracking-tight">Heroes</h2>
                    <p className="text-zinc-400 mt-1">Select a hero to view their skins.</p>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                    <input 
                      type="text" 
                      placeholder="Search heroes..." 
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full md:w-64 bg-zinc-900 border border-zinc-800 rounded-full py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/50 transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {filteredHeroes.map(hero => {
                    const heroFavs = favorites.filter(s => s.heroKey === hero.key);
                    const heroTreasures = heroFavs.filter(s => owned.some(o => o.id === s.id));
                    return (
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        key={hero.key}
                        onClick={() => handleHeroClick(hero)}
                        className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800 hover:border-orange-500/50 transition-colors text-left"
                      >
                        <img 
                          src={hero.portrait} 
                          alt={hero.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/20 to-transparent opacity-80" />
                        <div className="absolute bottom-0 left-0 right-0 p-4">
                          <p className="text-xs font-semibold text-orange-500 uppercase tracking-wider mb-1">{hero.role}</p>
                          <h3 className="text-lg font-bold text-white">{hero.name}</h3>
                          {heroFavs.length > 0 && (
                            <p className="text-xs text-zinc-400 mt-1 flex items-center gap-1">
                              <Heart className="w-3 h-3 fill-orange-500 text-orange-500" />
                              {heroTreasures.length} / {heroFavs.length}
                            </p>
                          )}
                        </div>
                      </motion.button>
                    );
                  })}
                  {filteredHeroes.length === 0 && (
                    <div className="col-span-full py-12 text-center text-zinc-500">
                      No heroes found matching "{searchQuery}"
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {view === 'heroes' && selectedHero && (
              <motion.div 
                key="hero-skins-view"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-8"
              >
                <button 
                  onClick={() => setSelectedHero(null)}
                  className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors group w-fit"
                >
                  <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                  Back to Heroes
                </button>

                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-zinc-800">
                  <div className="flex items-end gap-6">
                    <img 
                      src={selectedHero.portrait} 
                      alt={selectedHero.name}
                      referrerPolicy="no-referrer"
                      className="w-24 h-24 rounded-xl object-cover bg-zinc-900 border border-zinc-800"
                    />
                    <div>
                      <h2 className="text-4xl font-bold tracking-tight">{selectedHero.name}'s Skins</h2>
                      <p className="text-zinc-400 mt-2">
                        Browse and wishlist your favorite skins for {selectedHero.name}.
                      </p>
                    </div>
                  </div>
                  <div className="relative w-full md:w-auto">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                    <input 
                      type="text" 
                      placeholder="Search skins..." 
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full md:w-64 bg-zinc-900 border border-zinc-800 rounded-full py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/50 transition-all"
                    />
                  </div>
                </div>

                {renderFilters(heroSkins, true, true)}

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
                  {filteredHeroSkins.map(skin => {
                    const isFavorited = favorites.some(s => s.id === skin.id || (s.heroKey === skin.heroKey && s.name.toLowerCase() === skin.name.toLowerCase()));
                    const isOwned = owned.some(s => s.id === skin.id || (s.heroKey === skin.heroKey && s.name.toLowerCase() === skin.name.toLowerCase()));
                    return (
                      <div key={skin.id} className={`group relative bg-zinc-900 rounded-xl border-2 overflow-hidden flex flex-col transition-all duration-300 hover:scale-[1.02] shadow-lg ${RARITY_COLORS[skin.rarity] || 'border-zinc-800'}`}>
                        <div className="relative aspect-[3/4] overflow-hidden bg-zinc-800 cursor-pointer" onClick={() => setExpandedSkin(skin)}>
                          <img 
                            src={skin.imageUrl} 
                            alt={skin.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                          <div className="absolute top-1.5 right-1.5 flex flex-col gap-1.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={(e) => toggleOwned(e, skin)}
                              className="p-1.5 rounded-full bg-zinc-950/80 backdrop-blur-md border border-white/10 hover:bg-zinc-900 transition-colors"
                              title={isOwned ? "Remove from Owned" : "Mark as Owned"}
                            >
                              <CheckCircle className={`w-4 h-4 transition-colors ${isOwned ? 'text-emerald-500 fill-emerald-500/20' : 'text-white'}`} />
                            </button>
                            <button
                              onClick={(e) => toggleFavorite(e, skin)}
                              className="p-1.5 rounded-full bg-zinc-950/80 backdrop-blur-md border border-white/10 hover:bg-zinc-900 transition-colors"
                              title={isFavorited ? "Remove from Favorites" : "Add to Favorites"}
                            >
                              <Heart className={`w-4 h-4 transition-colors ${isFavorited ? 'fill-orange-500 text-orange-500' : 'text-white'}`} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {view === 'skins' && (
              <motion.div 
                key="skins-view"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-8"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-3xl font-bold tracking-tight">All Skins</h2>
                    <p className="text-zinc-400 mt-1">Browse skins across all heroes.</p>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                    <input 
                      type="text" 
                      placeholder="Search skins..." 
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full md:w-64 bg-zinc-900 border border-zinc-800 rounded-full py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/50 transition-all"
                    />
                  </div>
                </div>

                {renderFilters(allSkins, true, true)}

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
                  {filteredAllSkins.map(skin => {
                    const isFavorited = favorites.some(s => s.id === skin.id || (s.heroKey === skin.heroKey && s.name.toLowerCase() === skin.name.toLowerCase()));
                    const isOwned = owned.some(s => s.id === skin.id || (s.heroKey === skin.heroKey && s.name.toLowerCase() === skin.name.toLowerCase()));
                    return (
                      <div key={skin.id} className={`group relative bg-zinc-900 rounded-xl border-2 overflow-hidden flex flex-col transition-all duration-300 hover:scale-[1.02] shadow-lg ${RARITY_COLORS[skin.rarity] || 'border-zinc-800'}`}>
                        <div className="relative aspect-[3/4] overflow-hidden bg-zinc-800 cursor-pointer" onClick={() => setExpandedSkin(skin)}>
                          <img 
                            src={skin.imageUrl} 
                            alt={skin.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                          <div className="absolute top-1.5 right-1.5 flex flex-col gap-1.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={(e) => toggleOwned(e, skin)}
                              className="p-1.5 rounded-full bg-zinc-950/80 backdrop-blur-md border border-white/10 hover:bg-zinc-900 transition-colors"
                              title={isOwned ? "Remove from Owned" : "Mark as Owned"}
                            >
                              <CheckCircle className={`w-4 h-4 transition-colors ${isOwned ? 'text-emerald-500 fill-emerald-500/20' : 'text-white'}`} />
                            </button>
                            <button
                              onClick={(e) => toggleFavorite(e, skin)}
                              className="p-1.5 rounded-full bg-zinc-950/80 backdrop-blur-md border border-white/10 hover:bg-zinc-900 transition-colors"
                              title={isFavorited ? "Remove from Favorites" : "Add to Favorites"}
                            >
                              <Heart className={`w-4 h-4 transition-colors ${isFavorited ? 'fill-orange-500 text-orange-500' : 'text-white'}`} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {filteredAllSkins.length === 0 && (
                    <div className="col-span-full py-12 text-center text-zinc-500">
                      No skins found matching "{searchQuery}"
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {view === 'favorites' && (
              <motion.div 
                key="favorites-view"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-8"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-3xl font-bold tracking-tight">My Favorites</h2>
                    <p className="text-zinc-400 mt-1">Rank your favorite skins.</p>
                  </div>
                </div>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="relative w-full md:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                    <input 
                      type="text" 
                      placeholder="Search favorites..." 
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-full py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/50 transition-all"
                    />
                  </div>
                  {renderFilters(favorites, true, true)}
                </div>

                {favorites.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-24 text-center border border-dashed border-zinc-800 rounded-2xl">
                    <Heart className="w-12 h-12 text-zinc-700 mb-4" />
                    <h3 className="text-xl font-semibold mb-2">Your favorites list is empty</h3>
                    <p className="text-zinc-500 max-w-sm">
                      Browse heroes and click the heart icon on any skin to add it to your favorites.
                    </p>
                    <button 
                      onClick={() => setView('heroes')}
                      className="mt-6 px-6 py-2.5 bg-white text-black hover:bg-zinc-200 font-medium rounded-full transition-colors"
                    >
                      Browse Heroes
                    </button>
                  </div>
                ) : (
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  >
                    <SortableContext
                      items={filteredFavorites.map(s => s.id)}
                      strategy={rectSortingStrategy}
                    >
                      <div className="flex flex-wrap gap-3 min-h-[300px] w-full content-start">
                        {filteredFavorites.map((skin) => {
                          const globalRank = favorites.findIndex(s => s.id === skin.id) + 1;
                          const isOwned = owned.some(s => s.id === skin.id || (s.heroKey === skin.heroKey && s.name.toLowerCase() === skin.name.toLowerCase()));
                          const isFavorited = favorites.some(s => s.id === skin.id);
                          
                          return (
                            <SortableSkinItem
                              key={skin.id}
                              skin={skin}
                              globalRank={globalRank}
                              isOwned={isOwned}
                              isFavorited={isFavorited}
                              onToggleOwned={toggleOwned}
                              onToggleFavorite={toggleFavorite}
                              onRankChange={handleRankChange}
                              onExpand={(s) => setExpandedSkin(s)}
                            />
                          );
                        })}
                        {filteredFavorites.length === 0 && favorites.length > 0 && (
                          <div className="py-12 text-center text-zinc-500 w-full">
                            No favorites found matching your filters.
                          </div>
                        )}
                      </div>
                    </SortableContext>
                    
                    <DragOverlay adjustScale={true} dropAnimation={{
                      sideEffects: defaultDropAnimationSideEffects({
                        styles: {
                          active: {
                            opacity: '0.5',
                          },
                        },
                      }),
                    }}>
                      {activeId ? (
                        (() => {
                          const skin = favorites.find(s => s.id === activeId);
                          if (!skin) return null;
                          const globalRank = favorites.findIndex(s => s.id === skin.id) + 1;
                          const isOwned = owned.some(s => s.id === skin.id);
                          return (
                            <div className={`relative w-full aspect-[3/4] bg-zinc-900 border-2 rounded-xl overflow-hidden shadow-2xl border-orange-500 scale-105 ${RARITY_COLORS[skin.rarity] || 'border-zinc-800'}`}>
                              <img src={skin.imageUrl} alt={skin.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              <div className="absolute top-1.5 left-1.5 z-10">
                                <div className="w-10 bg-zinc-950/80 backdrop-blur-md border border-zinc-800 rounded text-center text-[10px] py-0.5 text-white font-bold">
                                  {globalRank}
                                </div>
                              </div>
                            </div>
                          );
                        })()
                      ) : null}
                    </DragOverlay>
                  </DndContext>
                )}
              </motion.div>
            )}
            {view === 'options' && (
              <motion.div 
                key="options-view"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-2xl mx-auto space-y-8"
              >
                <div>
                  <h2 className="text-3xl font-bold tracking-tight">Options</h2>
                  <p className="text-zinc-400 mt-1">Manage your data and database.</p>
                </div>

                <div className="grid gap-6">
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-orange-500/10 rounded-lg">
                        <Download className="w-5 h-5 text-orange-500" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold">Data Management</h3>
                        <p className="text-sm text-zinc-500">Import or export your favorites and owned skins.</p>
                      </div>
                    </div>
                    
                    <div className="flex flex-wrap gap-3 pt-2">
                      <input 
                        type="file" 
                        ref={fileInputRef} 
                        onChange={importData} 
                        accept=".json" 
                        className="hidden" 
                      />
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="flex-1 min-w-[140px] text-sm font-medium transition-colors flex items-center justify-center gap-2 text-zinc-100 border border-zinc-800 px-4 py-2.5 rounded-xl hover:bg-zinc-800"
                      >
                        <ArrowUp className="w-4 h-4" />
                        Import JSON
                      </button>
                      <button 
                        onClick={exportData}
                        className="flex-1 min-w-[140px] text-sm font-medium transition-colors flex items-center justify-center gap-2 text-zinc-100 border border-zinc-800 px-4 py-2.5 rounded-xl hover:bg-zinc-800"
                      >
                        <Download className="w-4 h-4" />
                        Export JSON
                      </button>
                      <button 
                        onClick={exportZip}
                        disabled={exporting}
                        className="w-full text-sm font-medium transition-colors flex items-center justify-center gap-2 text-orange-500 border border-orange-500/20 px-4 py-2.5 rounded-xl hover:bg-orange-500/10 disabled:opacity-50 relative overflow-hidden"
                      >
                        {exporting ? (
                          <>
                            <div className="absolute inset-0 bg-orange-500/10 transition-all" style={{ width: `${(exportProgress.current / exportProgress.total) * 100}%` }} />
                            <Loader2 className="w-4 h-4 animate-spin relative z-10" />
                            <span>Exporting ({exportProgress.current}/{exportProgress.total})</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-4 h-4" />
                            <span>Export Images ZIP</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-blue-500/10 rounded-lg">
                        <Database className="w-5 h-5 text-blue-500" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold">Database</h3>
                        <p className="text-sm text-zinc-500">Update skin data and hero information.</p>
                      </div>
                    </div>
                    
                    <div className="space-y-3 pt-2">
                      <button 
                        onClick={() => {
                          setFavorites(prev => syncSkinsWithData(prev));
                          setOwned(prev => syncSkinsWithData(prev));
                          alert("Data refreshed with latest skins.json information.");
                        }}
                        className="w-full text-sm font-medium transition-colors flex items-center justify-center gap-2 text-zinc-100 border border-zinc-800 px-4 py-2.5 rounded-xl hover:bg-zinc-800"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Refresh Current Data
                      </button>
                      <div className="p-4 bg-zinc-950/50 rounded-xl border border-zinc-800">
                        <p className="text-xs text-zinc-500 leading-relaxed">
                          To update the underlying database with new skins from the Overwatch Wiki, run the following command in your terminal:
                          <code className="block mt-2 p-2 bg-black rounded text-orange-400 font-mono">npm run scrape</code>
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>

      {/* Expanded Skin Modal */}
      <AnimatePresence>
        {expandedSkin && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setExpandedSkin(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 md:p-8 cursor-pointer"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className={`relative max-w-4xl w-full max-h-full flex flex-col md:flex-row bg-zinc-900 rounded-2xl overflow-hidden border-2 shadow-2xl cursor-default ${RARITY_COLORS[expandedSkin.rarity] || 'border-zinc-800'}`}
            >
              <button
                onClick={() => setExpandedSkin(null)}
                className="absolute top-4 right-4 p-2 rounded-full bg-black/50 hover:bg-black/80 text-white transition-colors z-10"
              >
                <X className="w-6 h-6" />
              </button>
              
              <div className="w-full md:w-2/3 bg-zinc-950 flex items-center justify-center p-4 min-h-[50vh] md:min-h-[70vh]">
                <img
                  src={expandedSkin.imageUrl}
                  alt={expandedSkin.name}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain drop-shadow-2xl"
                />
              </div>
              
              <div className="w-full md:w-1/3 p-6 md:p-8 flex flex-col justify-center border-t md:border-t-0 md:border-l border-zinc-800">
                <div className="space-y-6">
                  <div>
                    <p className="text-zinc-400 font-medium mb-1">{expandedSkin.heroName}</p>
                    <h2 className="text-3xl font-bold text-white">{expandedSkin.name}</h2>
                  </div>
                  
                    <div className="space-y-3 pt-4 border-t border-zinc-800/50">
                      <div>
                        <p className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Category</p>
                        <div className="flex items-center gap-2 mt-1">
                          <select 
                            value={(categoryOverrides[expandedSkin.id] || expandedSkin.category || 'Uncategorized').trim()}
                            onChange={(e) => {
                              const newVal = e.target.value;
                              if (newVal === 'NEW_CATEGORY') {
                                const custom = window.prompt('Enter new category name:');
                                if (custom) {
                                  const trimmed = custom.trim();
                                  if (trimmed) {
                                    setCategoryOverrides(prev => ({
                                      ...prev,
                                      [expandedSkin.id]: trimmed
                                    }));
                                  }
                                }
                              } else {
                                setCategoryOverrides(prev => ({
                                  ...prev,
                                  [expandedSkin.id]: newVal
                                }));
                              }
                            }}
                            className="bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-sm text-zinc-200 w-full focus:outline-none focus:ring-1 focus:ring-orange-500"
                          >
                            {allEvents.filter(ev => ev !== 'All').map(ev => (
                              <option key={ev} value={ev}>{ev}</option>
                            ))}
                            <option value="NEW_CATEGORY">+ Add New...</option>
                          </select>
                        </div>
                      </div>
                      {expandedSkin.price && (
                      <div>
                        <p className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Price</p>
                        <p className="text-zinc-200 font-medium">{expandedSkin.price}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-3 pt-6">
                    <button
                      onClick={(e) => toggleOwned(e, expandedSkin)}
                      className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-medium transition-all ${
                        owned.some(s => s.id === expandedSkin.id || (s.heroKey === expandedSkin.heroKey && s.name.toLowerCase() === expandedSkin.name.toLowerCase()))
                          ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 hover:bg-emerald-500/20'
                          : 'bg-zinc-800 text-white hover:bg-zinc-700'
                      }`}
                    >
                      <CheckCircle className="w-5 h-5" />
                      {owned.some(s => s.id === expandedSkin.id || (s.heroKey === expandedSkin.heroKey && s.name.toLowerCase() === expandedSkin.name.toLowerCase())) ? 'Owned' : 'Mark Owned'}
                    </button>
                    <button
                      onClick={(e) => toggleFavorite(e, expandedSkin)}
                      className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-medium transition-all ${
                        favorites.some(s => s.id === expandedSkin.id || (s.heroKey === expandedSkin.heroKey && s.name.toLowerCase() === expandedSkin.name.toLowerCase()))
                          ? 'bg-orange-500/10 text-orange-500 border border-orange-500/20 hover:bg-orange-500/20'
                          : 'bg-zinc-800 text-white hover:bg-zinc-700'
                      }`}
                    >
                      <Heart className={`w-5 h-5 ${favorites.some(s => s.id === expandedSkin.id || (s.heroKey === expandedSkin.heroKey && s.name.toLowerCase() === expandedSkin.name.toLowerCase())) ? 'fill-current' : ''}`} />
                      {favorites.some(s => s.id === expandedSkin.id || (s.heroKey === expandedSkin.heroKey && s.name.toLowerCase() === expandedSkin.name.toLowerCase())) ? 'Favorited' : 'Favorite'}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
