import axios from "axios";
import { soloFecha } from "../../utils/fechas";

export const getFreelances = async () => {
  try {
    const response = await axios.post(
      "/Users/getAllFreelances",
      {
        headers: {
          "Content-Type": "application/json",
        },
      }
    );
    const { data } = response.data.data;
    return data.map((freelance) => ({
      value: freelance.id_usuario,
      label: freelance.nombre_completo_freelance,
      fecha_vinculacion: soloFecha(freelance.usu_fch_creacion),
    }));;

  } catch (error) {
    return error;
  }
};
