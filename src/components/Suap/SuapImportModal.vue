<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { suapService } from "@/services/suap";
import type { SuapDiarioSummary, SuapPeriodo, SuapStatus } from "@/types/Suap";

type Step = 1 | 2 | 3;

const props = defineProps<{ isOpen: boolean }>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "imported"): void;
}>();

const step = ref<Step>(1);
const loading = ref(false);
const importing = ref(false);
const error = ref("");
const status = ref<SuapStatus | null>(null);

const username = ref("");
const password = ref("");

const periods = ref<SuapPeriodo[]>([]);
const selectedPeriod = ref("");
const diarios = ref<SuapDiarioSummary[]>([]);
const selectedIds = ref<number[]>([]);
const result = ref<{ created: number; updated: number } | null>(null);

const periodOptions = computed(() =>
  periods.value.map((periodo) => ({
    value: `${periodo.ano_letivo}-${periodo.periodo_letivo}`,
    label: `${periodo.ano_letivo}.${periodo.periodo_letivo}`,
  })),
);

const allSelected = computed(
  () =>
    diarios.value.length > 0 &&
    selectedIds.value.length === diarios.value.length,
);

function reset() {
  step.value = 1;
  loading.value = false;
  importing.value = false;
  error.value = "";
  status.value = null;
  username.value = "";
  password.value = "";
  periods.value = [];
  selectedPeriod.value = "";
  diarios.value = [];
  selectedIds.value = [];
  result.value = null;
}

function extractError(err: unknown) {
  const data = (err as { response?: { data?: any } })?.response?.data;

  return (
    data?.errors?.[0]?.message ??
    data?.message ??
    "Não foi possível concluir a operação. Tente novamente."
  );
}

function isSessionExpired(err: unknown) {
  return (
    (err as { response?: { data?: { code?: string } } })?.response?.data
      ?.code === "SUAP_SESSION_EXPIRED"
  );
}

function formatDate(value: string) {
  const [ano, mes, dia] = value.split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : value;
}

watch(
  () => props.isOpen,
  async (open) => {
    if (!open) return;

    reset();

    try {
      const { data } = await suapService.getStatus();
      status.value = data;

      if (data.connected) {
        await loadPeriods();
      }
    } catch {
      // Se o status falhar, o professor ainda pode conectar manualmente.
    }
  },
);

async function loadPeriods() {
  loading.value = true;
  error.value = "";

  try {
    const { data } = await suapService.getPeriods();
    periods.value = data.periods;

    const current = data.currentPeriod ?? data.periods[0] ?? null;
    selectedPeriod.value = current
      ? `${current.ano_letivo}-${current.periodo_letivo}`
      : "";

    step.value = 2;

    if (selectedPeriod.value) {
      await loadDiarios();
    }
  } catch (err) {
    if (isSessionExpired(err)) {
      step.value = 1;
      status.value = { connected: false, username: null, lastSyncAt: null };
      error.value =
        "Sua sessão do SUAP expirou. Informe suas credenciais novamente.";
    } else {
      error.value = extractError(err);
    }
  } finally {
    loading.value = false;
  }
}

async function handleAuthenticate() {
  if (!username.value.trim() || !password.value) return;

  loading.value = true;
  error.value = "";

  try {
    const { data } = await suapService.authenticate(
      username.value.trim(),
      password.value,
    );

    password.value = "";
    periods.value = data.periods;

    const current = data.currentPeriod ?? data.periods[0] ?? null;
    selectedPeriod.value = current
      ? `${current.ano_letivo}-${current.periodo_letivo}`
      : "";

    step.value = 2;

    if (selectedPeriod.value) {
      await loadDiarios();
    }
  } catch (err) {
    error.value = extractError(err);
  } finally {
    loading.value = false;
  }
}

async function loadDiarios() {
  const [ano, periodo] = selectedPeriod.value.split("-").map(Number);

  if (!ano || !periodo) return;

  loading.value = true;
  error.value = "";

  try {
    const { data } = await suapService.getDiarios(ano, periodo);
    diarios.value = data.diarios;
    selectedIds.value = data.diarios.map((diario) => diario.id);
  } catch (err) {
    diarios.value = [];
    selectedIds.value = [];
    error.value = isSessionExpired(err)
      ? "Sua sessão do SUAP expirou. Reconecte sua conta."
      : extractError(err);
  } finally {
    loading.value = false;
  }
}

function toggle(id: number) {
  selectedIds.value = selectedIds.value.includes(id)
    ? selectedIds.value.filter((item) => item !== id)
    : [...selectedIds.value, id];
}

function toggleAll() {
  selectedIds.value = allSelected.value
    ? []
    : diarios.value.map((diario) => diario.id);
}

async function handleImport() {
  const [ano, periodo] = selectedPeriod.value.split("-").map(Number);

  if (!ano || !periodo || selectedIds.value.length === 0) return;

  importing.value = true;
  error.value = "";

  try {
    const { data } = await suapService.importClasses(
      ano,
      periodo,
      selectedIds.value,
    );

    result.value = { created: data.created, updated: data.updated };
    step.value = 3;
    emit("imported");
  } catch (err) {
    error.value = isSessionExpired(err)
      ? "Sua sessão do SUAP expirou. Reconecte sua conta."
      : extractError(err);
  } finally {
    importing.value = false;
  }
}

function backToCredentials() {
  step.value = 1;
  error.value = "";
  diarios.value = [];
  selectedIds.value = [];
  password.value = "";
}

async function handleDisconnect() {
  try {
    await suapService.disconnect();
  } catch {
    // Mesmo se falhar, voltamos para a tela de credenciais.
  }

  backToCredentials();
  status.value = { connected: false, username: null, lastSyncAt: null };
}
</script>

<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-school-900/40 backdrop-blur-sm"
  >
    <div
      class="bg-white dark:bg-lousa-800 border border-school-200 dark:border-lousa-700 w-full max-w-2xl rounded-3xl shadow-2xl p-6 sm:p-8 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-200"
    >
      <div class="flex justify-between items-start mb-6">
        <div>
          <h2 class="text-xl font-bold text-school-800 dark:text-lousa-100">
            Importar do
            <span class="text-indigo-600 dark:text-indigo-400">SUAP</span>
          </h2>
          <p class="text-sm text-school-500 dark:text-lousa-400 mt-1">
            Suas turmas são criadas a partir dos diários vinculados à sua conta.
          </p>
        </div>
        <button
          @click="emit('close')"
          class="w-8 h-8 flex items-center justify-center rounded-lg text-school-400 dark:text-lousa-500 hover:bg-school-50 dark:hover:bg-lousa-700 hover:text-school-600 dark:hover:text-lousa-300 transition-colors"
          title="Fechar"
        >
          <i class="pi pi-times"></i>
        </button>
      </div>

      <div
        v-if="error"
        class="mb-5 flex items-start gap-3 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/20 px-4 py-3 text-sm text-red-700 dark:text-red-300"
      >
        <i class="pi pi-exclamation-circle mt-0.5"></i>
        <span>{{ error }}</span>
      </div>

      <!-- Passo 1: credenciais -->
      <form
        v-if="step === 1"
        @submit.prevent="handleAuthenticate"
        class="space-y-5"
      >
        <div>
          <label
            class="block text-xs font-bold text-school-500 dark:text-lousa-400 uppercase tracking-wider mb-2 px-1"
          >
            Matrícula do SUAP
          </label>
          <input
            v-model="username"
            type="text"
            inputmode="numeric"
            autocomplete="username"
            placeholder="Ex: 202612345678"
            required
            class="w-full bg-school-50/50 dark:bg-lousa-700/50 border border-school-200 dark:border-lousa-600 rounded-xl px-4 py-3 text-school-800 dark:text-lousa-100 placeholder-school-400 dark:placeholder-lousa-500 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
          />
        </div>

        <div>
          <label
            class="block text-xs font-bold text-school-500 dark:text-lousa-400 uppercase tracking-wider mb-2 px-1"
          >
            Senha do SUAP
          </label>
          <input
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="Sua senha institucional"
            required
            class="w-full bg-school-50/50 dark:bg-lousa-700/50 border border-school-200 dark:border-lousa-600 rounded-xl px-4 py-3 text-school-800 dark:text-lousa-100 placeholder-school-400 dark:placeholder-lousa-500 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
          />
        </div>

        <p class="text-xs text-school-500 dark:text-lousa-400 flex items-start gap-2">
          <i class="pi pi-lock mt-0.5"></i>
          <span>
            Sua senha é usada apenas para autenticar no SUAP e não é armazenada.
          </span>
        </p>

        <div class="flex justify-end gap-3 pt-2">
          <button
            type="button"
            @click="emit('close')"
            class="px-5 py-2.5 text-sm font-semibold rounded-xl text-school-600 dark:text-lousa-300 hover:bg-school-100 dark:hover:bg-lousa-700 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            :disabled="loading"
            class="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 dark:bg-indigo-500 rounded-xl hover:bg-indigo-700 dark:hover:bg-indigo-600 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
          >
            <i v-if="loading" class="pi pi-spin pi-spinner text-xs"></i>
            <i v-else class="pi pi-sign-in text-xs"></i>
            {{ loading ? "Conectando..." : "Conectar ao SUAP" }}
          </button>
        </div>
      </form>

      <!-- Passo 2: seleção de período e diários -->
      <div v-else-if="step === 2" class="space-y-5">
        <div
          v-if="status?.connected"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-900/50 px-4 py-3"
        >
          <span class="text-sm text-emerald-700 dark:text-emerald-300">
            <i class="pi pi-check-circle mr-2"></i>
            Conectado como <strong>{{ status.username }}</strong>
          </span>
          <button
            type="button"
            @click="handleDisconnect"
            class="text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
          >
            Desconectar
          </button>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-end gap-3">
          <div class="flex-1">
            <label
              class="block text-xs font-bold text-school-500 dark:text-lousa-400 uppercase tracking-wider mb-2 px-1"
            >
              Período letivo
            </label>
            <select
              v-model="selectedPeriod"
              @change="loadDiarios"
              class="w-full bg-school-50/50 dark:bg-lousa-700/50 border border-school-200 dark:border-lousa-600 rounded-xl px-4 py-3 text-school-800 dark:text-lousa-100 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
            >
              <option
                v-for="option in periodOptions"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
          </div>

          <button
            type="button"
            @click="loadDiarios"
            :disabled="loading"
            class="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold rounded-xl border border-school-200 dark:border-lousa-600 text-school-600 dark:text-lousa-300 hover:bg-school-100 dark:hover:bg-lousa-700 disabled:opacity-60 transition-colors"
          >
            <i class="pi pi-refresh text-xs" :class="{ 'pi-spin': loading }"></i>
            Atualizar
          </button>
        </div>

        <div v-if="loading" class="space-y-2">
          <div
            v-for="i in 3"
            :key="i"
            class="h-16 rounded-xl bg-school-100 dark:bg-lousa-700/50 animate-pulse"
          ></div>
        </div>

        <div v-else-if="diarios.length === 0" class="py-10 text-center">
          <i class="pi pi-inbox text-4xl text-school-300 dark:text-lousa-600"></i>
          <p class="mt-3 text-sm text-school-500 dark:text-lousa-400">
            Nenhum diário encontrado neste período.
          </p>
        </div>

        <div v-else class="space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-sm font-semibold text-school-600 dark:text-lousa-300">
              {{ diarios.length }} diário(s) encontrado(s)
            </span>
            <button
              type="button"
              @click="toggleAll"
              class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              {{ allSelected ? "Desmarcar todos" : "Selecionar todos" }}
            </button>
          </div>

          <div class="max-h-64 overflow-y-auto space-y-2 pr-1">
            <label
              v-for="diario in diarios"
              :key="diario.id"
              class="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors"
              :class="
                selectedIds.includes(diario.id)
                  ? 'border-indigo-400 bg-indigo-50/60 dark:bg-indigo-900/20'
                  : 'border-school-200 dark:border-lousa-600 hover:bg-school-50 dark:hover:bg-lousa-700/40'
              "
            >
              <input
                type="checkbox"
                :checked="selectedIds.includes(diario.id)"
                @change="toggle(diario.id)"
                class="mt-1 h-4 w-4 accent-indigo-600"
              />
              <div class="min-w-0">
                <p
                  class="font-semibold text-school-800 dark:text-lousa-100 truncate"
                >
                  {{ diario.componenteCurricular }}
                </p>
                <p class="text-xs text-school-500 dark:text-lousa-400">
                  {{ diario.locaisDeAula.join(", ") || "Sem local definido" }}
                </p>
                <p
                  class="text-[11px] text-school-400 dark:text-lousa-500 font-mono mt-0.5"
                >
                  {{ formatDate(diario.dataInicio) }} –
                  {{ formatDate(diario.dataFim) }} · Diário {{ diario.id }}
                </p>
              </div>
            </label>
          </div>
        </div>

        <div class="flex flex-wrap justify-between gap-3 pt-2">
          <button
            type="button"
            @click="backToCredentials"
            class="px-4 py-2.5 text-sm font-semibold rounded-xl text-school-600 dark:text-lousa-300 hover:bg-school-100 dark:hover:bg-lousa-700 transition-colors"
          >
            <i class="pi pi-arrow-left text-xs mr-2"></i>
            Usar outra conta
          </button>

          <button
            type="button"
            @click="handleImport"
            :disabled="importing || loading || selectedIds.length === 0"
            class="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 dark:bg-indigo-500 rounded-xl hover:bg-indigo-700 dark:hover:bg-indigo-600 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
          >
            <i
              class="pi text-xs"
              :class="importing ? 'pi-spin pi-spinner' : 'pi-download'"
            ></i>
            {{
              importing
                ? "Importando..."
                : `Importar ${selectedIds.length} turma(s)`
            }}
          </button>
        </div>
      </div>

      <!-- Passo 3: resultado -->
      <div v-else class="py-6 text-center space-y-4">
        <div
          class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-900/30"
        >
          <i
            class="pi pi-check-circle text-3xl text-emerald-600 dark:text-emerald-400"
          ></i>
        </div>

        <div>
          <h3 class="text-lg font-bold text-school-800 dark:text-lousa-100">
            Importação concluída
          </h3>
          <p class="text-sm text-school-500 dark:text-lousa-400 mt-1">
            {{ result?.created ?? 0 }} turma(s) criada(s) e
            {{ result?.updated ?? 0 }} atualizada(s).
          </p>
        </div>

        <button
          type="button"
          @click="emit('close')"
          class="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 dark:bg-indigo-500 rounded-xl hover:bg-indigo-700 dark:hover:bg-indigo-600 transition-all"
        >
          Concluir
        </button>
      </div>
    </div>
  </div>
</template>
