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
      // Os itens somem na hora e o aviso aparece já; o servidor confirma em segundo plano.
      // Se ele recusar, os itens voltam (feito dentro de remove/removeMany) e o erro aparece.
      const request = ids.length === 1 ? remove(ids[0]!) : removeMany(ids);
      const done = request.then(
        () => true,
        (e: unknown) => {
          toast({ message: errorMessage(e), kind: "error" });
          return false;
        },
      );
      toast({
        message: ids.length === 1 ? `${entries[0]!.snapshot.name} excluído` : `${ids.length} itens excluídos`,
        // 8 s: tempo para perceber o engano e tocar em "Desfazer".
        duration: 8000,
        action: {
          label: "Desfazer",
          onPress: () => {
            // Se a exclusão ainda estiver em andamento, o desfazer espera ela terminar.
            done.then((ok) => (ok ? restore(ids) : undefined)).catch((e: unknown) =>
              toast({ message: e instanceof Error ? e.message : "Não foi possível desfazer", kind: "error" }),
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
