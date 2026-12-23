import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Crown, Loader2, Lock, Move, Search, Sparkles, X } from 'lucide-react';
import {
  CHARACTER_CATEGORIES,
  CHARACTER_PRESETS,
  resolveCharacterByAvatarUrl,
  searchFreeSketchfabCharacters,
  type CharacterCategory,
  type CharacterPreset,
} from '../data/characters';
import { usePopcorn } from '../store/usePopcornStore';
import { SketchfabCharacterGallery, SketchfabLiveViewport } from './SketchfabViewport';

const PAGE_SIZE = 24;

export function CharactersGalleryView() {
  const { profile, canUse3DChars, updateProfile, setActiveTab } = usePopcorn();
  const [selectedCategory, setSelectedCategory] = useState<'Tout' | CharacterCategory>('Tout');
  const [search, setSearch] = useState('');
  const [remoteResults, setRemoteResults] = useState<CharacterPreset[] | null>(null);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [previewChar, setPreviewChar] = useState<CharacterPreset | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const equippedCharacter = resolveCharacterByAvatarUrl(profile?.avatar_url) ?? CHARACTER_PRESETS[0];
  const activeCharacter = !canUse3DChars && previewChar ? previewChar : equippedCharacter;

  const filteredCharacters = useMemo(() => {
    if (remoteResults) return remoteResults;
    const q = search.trim().toLowerCase();
    return CHARACTER_PRESETS.filter((char) => {
      if (selectedCategory !== 'Tout' && char.category !== selectedCategory) return false;
      if (!q) return true;
      return char.name.toLowerCase().includes(q) || char.category.toLowerCase().includes(q);
    });
  }, [selectedCategory, search, remoteResults]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedCategory, search, remoteResults]);

  if (!profile) return null;

  const visibleCharacters = filteredCharacters.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredCharacters.length - visibleCharacters.length);

  const handleRemoteSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = search.trim();
    if (!q) {
      setRemoteResults(null);
      return;
    }
    setSearchingRemote(true);
    const items = await searchFreeSketchfabCharacters(q);
    setRemoteResults(items);
    setSearchingRemote(false);
  };

  const handleSelectCharacter = (char: CharacterPreset) => {
    if (canUse3DChars) {
      updateProfile({ avatar_url: char.avatarUrl });
    } else {
      setPreviewChar(char);
    }
    if (window.scrollY > 220) {
      stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  return (
    <div className="w-full space-y-4 sm:space-y-5 pb-10">
      {/* Header + Back Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="min-h-[40px] px-3.5 py-2 rounded-full glass-clear hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Retour</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-2xl font-bold text-white flex items-center gap-2 truncate">
              <Sparkles className="w-5 h-5 text-[#F5DABF] shrink-0" />
              <span>Personnages 3D ({CHARACTER_PRESETS.length})</span>
            </h1>
            <p className="text-xs text-white/70 truncate">
              {canUse3DChars
                ? 'Déplacez librement le personnage en 3D et déclenchez ses animations'
                : 'Aperçu libre · Sélection réservée aux plans Loge+, VVIP à vie ou Pack 3D'}
            </p>
          </div>
        </div>

        {!canUse3DChars && (
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="min-h-[40px] px-4 py-2 rounded-full bg-[#F5DABF] text-[#1C1410] hover:bg-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Débloquer la sélection</span>
          </button>
        )}
      </div>

      {/* Non-blocking Free Mode Notice */}
      {!canUse3DChars && (
        <div className="glass-clear rounded-[16px] px-4 py-3 border border-amber-300/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="text-xs text-white/80 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>
              Mode gratuit : vous pouvez explorer et manipuler tous les personnages en 3D. Pour en équiper un dans vos salles, passez à{' '}
              <strong className="text-[#F5DABF]">Loge</strong>, <strong className="text-amber-300">VVIP à vie</strong> ou au{' '}
              <strong className="text-[#F5DABF]">Pack 3D (1 200 FCFA)</strong>.
            </span>
          </p>
        </div>
      )}

      {/* Spacious Interactive 3D Stage */}
      <div
        ref={stageRef}
        className="liquid-glass-card rounded-[24px] p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[minmax(0,360px)_1fr] gap-4 sm:gap-6 items-center"
      >
        <SketchfabLiveViewport
          uid={activeCharacter.uid}
          thumbUrl={activeCharacter.thumbUrl}
          name={activeCharacter.name}
          priority="high"
          interactive
          showMoveButton
          className="w-full h-[220px] sm:h-[260px] rounded-[18px] border border-[#F5DABF]/30 bg-[#120d11]"
        />

        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            {canUse3DChars ? (
              <span className="inline-flex items-center gap-1.5 text-[#F5DABF]">
                <Check className="w-4 h-4 shrink-0" />
                <span>Utilisé comme avatar</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Aperçu uniquement · Non sélectionnable</span>
              </span>
            )}
            <span aria-hidden="true" className="text-white/40">
              ·
            </span>
            <span className="text-white/75 font-medium truncate">{activeCharacter.category}</span>
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white truncate">
            {activeCharacter.name}
          </h2>

          <p className="text-xs sm:text-sm text-white/75 flex items-center gap-2">
            <Move className="w-4 h-4 text-[#F5DABF] shrink-0" />
            <span>
              Glisser pour bouger et pivoter librement · Molette pour zoomer · Bouton « Mouvement » pour animer
            </span>
          </p>

          {canUse3DChars ? (
            <p className="text-xs text-white/60">
              Sélectionnez n’importe quel personnage dans la grille ci-dessous pour l’inspecter en 3D et l’équiper dans les salles cinéma.
            </p>
          ) : (
            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="min-h-[42px] px-5 py-2.5 rounded-full bg-[#F5DABF] text-[#1C1410] hover:bg-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Crown className="w-4 h-4" />
                <span>Débloquer pour équiper cet avatar</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Category Filter Bar & Search */}
      <div className="liquid-glass-card rounded-[20px] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
            {CHARACTER_CATEGORIES.map((cat) => {
              const active = !remoteResults && selectedCategory === cat;
              const count =
                cat === 'Tout'
                  ? CHARACTER_PRESETS.length
                  : CHARACTER_PRESETS.filter((c) => c.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setRemoteResults(null);
                    setSelectedCategory(cat);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                    active
                      ? 'bg-white text-[#1C1410] font-bold shadow'
                      : 'glass-clear text-white/80 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          <form onSubmit={handleRemoteSearch} className="flex items-center gap-2 w-full lg:w-auto shrink-0">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-white/60 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (!e.target.value.trim()) setRemoteResults(null);
                }}
                placeholder="Rechercher un personnage 3D..."
                className="w-full pl-8 pr-8 py-2 rounded-full bg-black/35 border border-white/18 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#F5DABF]/60"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setRemoteResults(null);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/60 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {search.trim().length >= 2 && (
              <button
                type="submit"
                disabled={searchingRemote}
                className="px-3.5 py-2 rounded-full bg-[#6C151E] hover:brightness-110 text-white text-xs font-bold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 shrink-0"
              >
                {searchingRemote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                <span>Rechercher plus</span>
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Fast Paginated 3D Character Grid */}
      {filteredCharacters.length === 0 ? (
        <div className="liquid-glass-card rounded-[20px] p-8 text-center space-y-3">
          <p className="text-xs text-white/75">
            Aucun personnage trouvé pour « {search} ».
          </p>
          {search.trim().length >= 2 && (
            <button
              type="button"
              onClick={() => void handleRemoteSearch()}
              disabled={searchingRemote}
              className="px-4 py-2 rounded-full bg-[#6C151E] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-2"
            >
              {searchingRemote && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Rechercher plus de personnages pour « {search} »</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <SketchfabCharacterGallery
            characters={visibleCharacters}
            selectedId={activeCharacter?.id}
            onSelect={handleSelectCharacter}
            layout="grid"
            stageHeightClass="h-[136px] sm:h-[150px]"
          />

          {remainingCount > 0 && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="px-5 py-2.5 rounded-full glass-clear hover:bg-white/20 text-xs font-bold text-[#F5DABF] cursor-pointer transition-colors"
              >
                Afficher plus ({remainingCount} restants)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
