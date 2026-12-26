"use client"
import {useParams} from "next/navigation"
import Editor from "../../../admin/editor"
export default function Edit(){const {id}=useParams<{id:string}>();return <Editor key={id} id={id}/>}