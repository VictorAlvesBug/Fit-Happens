import { useCallback } from "react";
import type { DiaryEntry } from "@fit-happens/shared";
import { useDiary } from "./diary";
import { useToast } from "./ui";

/**
 * Exclui itens e mostra o aviso com "Desfazer" (8 s).
 * Um item: sem confirmação. Vários: quem chama confirma antes.
 */
export function useDeleteWithUndo() {
  const { remove, removeMany, restore } = useDiary();
  const toast = useToast();
  return useCallback(
    async (entries: DiaryEntry[]) => {
      const ids = entries.map((e) => e._id);
      if (ids.length === 1) await remove(ids[0]!);
      else await removeMany(ids);
      toast({
        message: ids.length === 1 ? `${entries[0]!.snapshot.name} excluído` : `${ids.length} itens excluídos`,
        // 8 s: tempo para perceber o engano e tocar em "Desfazer".
        duration: 8000,
        action: {
          label: "Desfazer",
          onPress: () => {
            restore(ids).catch((e: unknown) =>
              toast({ message: e instanceof Error ? e.message : "Não foi possível desfazer" }),
            );
          },
        },
      });
    },
    [remove, removeMany, restore, toast],
  );
}

/** Mensagem curta de um erro qualquer. */
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));
